import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  addToToday,
  deleteEntry,
  deleteMeal,
  type Budget,
  type Entry,
  type Food,
  type Meal,
  type Product,
  type Suggestion,
} from './api.ts'
import { AdjustDialog } from './AdjustDialog.tsx'
import { allLeft, EMPTY, type Fields, goalState, nextMeal, recommended, toBudget } from './budget.ts'
import { BudgetForm } from './BudgetForm.tsx'
import { FilterDialog } from './FilterDialog.tsx'
import { FoodDialog } from './FoodDialog.tsx'
import { GoalDialog } from './GoalDialog.tsx'
import { Icon } from './Icon.tsx'
import { apiText, useTexts } from './language.ts'
import { MealDialog } from './MealDialog.tsx'
import { SuggestionCard } from './SuggestionCard.tsx'
import { Toast } from './Toast.tsx'
import { Today } from './Today.tsx'
import { foldAway } from './removed.ts'
import { flyIntoRing, showRing } from './tracked.ts'
import { useSlide } from './useSlide.ts'
import { useSuggestions } from './useSuggestions.ts'
import { useToday } from './useToday.ts'

interface Props {
  edits: Partial<Fields>
  onEdit: (edits: Partial<Fields>) => void
  /** The account was created today. */
  firstDay: boolean
}

/** What has just happened. */
interface Done {
  /** Different every time. */
  id: number
  text: string
  /** Set if something was added to this meal. */
  added?: Meal
  undo: () => Promise<unknown>
}

/** The start page: see what is left of the day, get meals that fit, track them. */
export function Planner({ edits, onEdit, firstDay }: Props) {
  const t = useTexts()
  const { day, error, busy, load, change } = useToday()
  const [dialog, setDialog] = useState<'goal' | 'food' | 'filter' | Meal | null>(null)

  const [done, setDone] = useState<Done | null>(null)
  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setDone(null), 6000)
    return () => clearTimeout(timer)
  }, [done])

  // The form shows what is recommended for the meal, unless the user typed
  // something else.
  const meal = edits.meal ?? nextMeal(day)
  const planned = useMemo(
    () => ({ ...EMPTY, ...recommended(day, meal, firstDay), meal }),
    [day, meal, firstDay],
  )
  const fields = useMemo(() => ({ ...planned, ...edits }), [planned, edits])
  /** Food that has to be in every suggestion. */
  const [wanted, setWanted] = useState<Product[]>([])
  const budget = useMemo(() => {
    const budget = toBudget(fields)
    if (!budget || wanted.length === 0) return budget
    return { ...budget, product_ids: wanted.map(({ id }) => id) }
  }, [fields, wanted])
  const { answer, retry } = useSuggestions(budget)
  const [selected, setSelected] = useState<Suggestion | null>(null)

  /** The suggestion that is open to change its amounts. Kept with its budget,
      because there can be new suggestions in the meantime. */
  const [adjusting, setAdjusting] = useState<{ suggestion: Suggestion; budget: Budget } | null>(
    null,
  )

  const list = useRef<HTMLElement>(null)
  useSlide(list, answer)

  // On a phone only the edge of the next card is visible when it is tapped.
  useEffect(() => {
    if (!selected) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    list.current?.querySelector('.selected')?.scrollIntoView({
      behavior: calm ? 'auto' : 'smooth',
      block: 'nearest',
      inline: 'start',
    })
  }, [selected])

  const goal = day?.goal ?? null
  const suggestions = (budget && answer?.suggestions) || []
  // Every answer has new suggestions, so it starts with the best match again.
  const current = suggestions.find((one) => one === selected) ?? suggestions[0]
  const changed =
    goal !== null &&
    (Object.keys(EMPTY) as (keyof Fields)[]).some((name) => fields[name] !== planned[name])

  const most = allLeft(day)
  const atMax = (Object.keys(most) as (keyof Fields)[]).every((name) => fields[name] === most[name])

  function edit(change: Partial<Fields>) {
    // Another meal comes with its own recommendation.
    onEdit(change.meal && goal ? change : { ...edits, ...change })
  }

  const openMeal =
    dialog !== 'goal' && dialog !== 'food' && dialog !== 'filter' ? dialog : null
  const eaten = day?.entries.filter((entry) => entry.meal === openMeal) ?? []

  const wantedNames = wanted.map(({ name }) => name).join(' + ')

  let message = ''
  if (error) {
    message = apiText(error, t)
  } else if (fields.kcal === '') {
    // The ring says it all.
  } else if (!budget) {
    message = t.limits
  } else if (answer && !answer.suggestions) {
    message = t.noSuggestions
  } else if (answer && suggestions.length === 0) {
    message =
      wanted.length > 0
        ? t.nothingFitsWith(answer.budget.kcal, wantedNames)
        : t.nothingFits(answer.budget.kcal, answer.budget.meal)
  }

  /** "lunch removed" becomes "Lunch removed". */
  function report(text: string, undo: Done['undo'], added?: Meal) {
    setDone({ id: Date.now(), text: text[0].toUpperCase() + text.slice(1), undo, added })
  }

  /** After food was added. The form goes on to the next meal, for any food. */
  function tracked(entries: Entry[]) {
    const { meal } = entries[0]
    onEdit({})
    setWanted([])
    report(t.added(t.meals[meal]), () => Promise.all(entries.map(({ id }) => deleteEntry(id))), meal)
    // `day` is still the one from before the food was added.
    const now = day && { ...day, entries: [...day.entries, ...entries] }
    showRing(goalState(day) !== 'reached' && goalState(now) === 'reached')
  }

  async function choose(meal: Meal, foods: Food[], card: HTMLElement) {
    let added: Entry[] = []
    const worked = await change(async () => {
      added = await addToToday(meal, foods)
      flyIntoRing(card)
      setAdjusting(null)
    })
    if (worked) tracked(added)
  }

  async function remove(what: string, entries: Entry[], action: () => Promise<void>) {
    const worked = await change(action)
    if (worked) report(t.removed(what), () => addToToday(entries[0].meal, entries))
    return worked
  }

  const toast = done && (
    <Toast
      key={done.id}
      text={done.text}
      onUndo={async () => {
        if (await change(done.undo)) setDone(null)
      }}
    />
  )

  return (
    <>
      <BudgetForm
        fields={fields}
        onChange={edit}
        day={day}
        changed={changed}
        onReset={() => onEdit({ meal })}
        canMax={'kcal' in most}
        atMax={atMax}
        onMax={() => edit(most)}
        onEditGoal={() => setDialog('goal')}
        onAddFood={() => setDialog('food')}
      />

      {/* Also without suggestions, if the filter is the reason. */}
      {budget && (suggestions.length > 0 || wanted.length > 0) && (
        <div className="results-head">
          <h2>{t.chooseYourMeal}</h2>
          <button
            type="button"
            className={wanted.length > 0 ? 'button strong filter-button' : 'button filter-button'}
            aria-label={wantedNames ? `${t.filter}: ${wantedNames}` : t.filter}
            onClick={() => setDialog('filter')}
          >
            <Icon path="M21 4H3l7 8.5V19l4 2v-8.5z" />
            {wanted.length > 0 && wanted.length}
          </button>
        </div>
      )}

      <p className="notice" role="status">
        {message}
      </p>
      {budget && answer?.suggestions === null && (
        <button type="button" className="button retry" onClick={retry}>
          {t.tryAgain}
        </button>
      )}

      <section className="results" aria-label={t.suggestions} tabIndex={0} ref={list}>
        {answer &&
          suggestions.map((suggestion) => (
            <SuggestionCard
              key={suggestion.items.map((item) => item.product_id).join('+')}
              suggestion={suggestion}
              budget={answer.budget}
              selected={suggestion === current}
              onSelect={() => setSelected(suggestion)}
              busy={busy}
              onChoose={
                goal
                  ? () =>
                      choose(
                        answer.budget.meal,
                        suggestion.items,
                        list.current!.querySelector<HTMLElement>('.selected')!,
                      )
                  : undefined
              }
              onAdjust={() => setAdjusting({ suggestion, budget: answer.budget })}
            />
          ))}
      </section>

      {day && goal && (
        <Today
          day={day}
          busy={busy}
          fresh={done?.added}
          onOpen={setDialog}
          onRemove={async (entries, row) => {
            const [{ day, meal }] = entries
            const fold = foldAway(row)
            const removed = await remove(t.meals[meal], entries, async () => {
              await Promise.all([deleteMeal(day, meal), fold?.finished])
            })
            // It is still there, so show it again.
            if (!removed) fold?.cancel()
          }}
        />
      )}

      {dialog === 'goal' && (
        <GoalDialog
          goal={goal}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            onEdit({})
            load()
          }}
        />
      )}
      {dialog === 'filter' && (
        <FilterDialog wanted={wanted} onChange={setWanted} onClose={() => setDialog(null)} />
      )}
      {dialog === 'food' && (
        <FoodDialog
          meal={fields.meal}
          onClose={() => setDialog(null)}
          onSaved={async (added) => {
            setDialog(null)
            await load()
            tracked(added)
          }}
        />
      )}
      {adjusting && (
        <AdjustDialog
          {...adjusting}
          error={error}
          busy={busy}
          onChoose={(items, card) => choose(adjusting.budget.meal, items, card)}
          onClose={() => setAdjusting(null)}
        />
      )}
      {openMeal && eaten.length > 0 && (
        <MealDialog
          meal={openMeal}
          entries={eaten}
          error={error}
          busy={busy}
          toast={toast}
          onRemove={async (entry) => {
            const removed = await remove(entry.name, [entry], () => deleteEntry(entry.id))
            if (removed && eaten.length === 1) setDialog(null)
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {/* Not inside of the page, which moves when it is swiped away. */}
      {!(openMeal && eaten.length > 0) && toast && createPortal(toast, document.body)}
    </>
  )
}
