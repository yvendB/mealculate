import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  type Activity,
  addActivity,
  changeActivity,
  addToToday,
  deleteActivity,
  deleteEntry,
  deleteMeal,
  type Budget,
  type Entry,
  type Food,
  type Goal,
  type Meal,
  MEALS,
  type Product,
  type Suggestion,
} from './api.ts'
import { ActivityDialog } from './ActivityDialog.tsx'
import { AdjustDialog } from './AdjustDialog.tsx'
import { allLeft, type Edits, EMPTY, goalState, macrosFor, MAX_KCAL, mealLimit, nextMeal, recommended, toBudget, total, withSport } from './budget.ts'
import { type Body, complete, dailyCalories } from './calories.ts'
import { BudgetForm } from './BudgetForm.tsx'
import { FilterDialog } from './FilterDialog.tsx'
import { FoodDialog } from './FoodDialog.tsx'
import { GoalDialog } from './GoalDialog.tsx'
import { Icon } from './Icon.tsx'
import { apiText, useTexts } from './language.ts'
import { MealDialog } from './MealDialog.tsx'
import { NewGoalDialog } from './NewGoalDialog.tsx'
import { SuggestionCard } from './SuggestionCard.tsx'
import { Toast } from './Toast.tsx'
import { type Row, Today } from './Today.tsx'
import { type Fold, foldAway } from './removed.ts'
import { flyIntoRing, showRing } from './tracked.ts'
import { useSlide } from './useSlide.ts'
import { useSuggestions } from './useSuggestions.ts'
import { useToday } from './useToday.ts'

interface Props {
  edits: Edits
  onEdit: (edits: Edits) => void
  /** The account was created today. */
  firstDay: boolean
}

/** What has just happened. */
interface Done {
  /** Different every time. */
  id: number
  text: string
  /** The row of what was added, in one of the lists below. */
  added?: string
  undo: () => Promise<unknown>
}

/** The start page: see what is left of the day, get meals that fit, track them. */
export function Planner({ edits, onEdit, firstDay }: Props) {
  const t = useTexts()
  const { day: saved, error, busy, load, change } = useToday()
  const day = useMemo(() => withSport(saved), [saved])
  const [dialog, setDialog] = useState<'goal' | 'food' | 'activity' | 'filter' | Meal | null>(null)

  /** The one that is being changed. */
  const [changing, setChanging] = useState<Activity | null>(null)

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
  const fields = useMemo(() => {
    // The ring rounds up, and without a sport that was removed the goal is smaller.
    const limit = mealLimit(day)
    const typed = Number(edits.kcal) > limit ? { ...edits, kcal: String(limit) } : edits
    const other = typed.kcal && typed.kcal !== planned.kcal
    return { ...planned, ...typed, ...(other && macrosFor(day, Number(typed.kcal))) }
  }, [day, planned, edits])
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

  /** Set while the question is open whether the goal should follow a new weight. */
  const [newWeight, setNewWeight] = useState<{ body: Body; goal: Goal; then: () => void } | null>(
    null,
  )

  const list = useRef<HTMLElement>(null)
  useSlide(list, answer)

  /** The row that is closed, until it is really gone. */
  const folded = useRef<{ row: HTMLElement; fold: Fold } | null>(null)
  // Before the browser shows the list without the row.
  useLayoutEffect(() => {
    if (!folded.current || folded.current.row.isConnected) return
    folded.current.fold.end()
    folded.current = null
  }, [saved])

  /** Where the lists of today start on the page, while they should not move. */
  const steady = useRef<number | null>(null)
  const lists = useRef<HTMLDivElement>(null)
  // Removing something changes the suggestions above, and their height. Scrolls along,
  // so that the lists stay where they are on the screen.
  useLayoutEffect(() => {
    if (steady.current === null || !lists.current) return
    const top = lists.current.offsetTop
    if (top !== steady.current) window.scrollBy(0, top - steady.current)
    // The suggestions are the last thing that changes.
    steady.current = busy || (budget && answer?.budget !== budget) ? top : null
  }, [saved, busy, budget, answer])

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
  const changed = goal !== null && fields.kcal !== planned.kcal

  const most = allLeft(day)

  function edit(change: Edits) {
    // Another meal comes with its own recommendation.
    onEdit(change.meal && goal ? change : { ...edits, ...change })
  }

  const openMeal = MEALS.find((meal) => meal === dialog)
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
  function report(text: string, undo: Done['undo'], added?: string) {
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

  async function remove(what: string, action: () => Promise<void>, undo: Done['undo']) {
    steady.current = lists.current?.offsetTop ?? null
    const worked = await change(action)
    if (worked) report(t.removed(what), undo)
    return worked
  }

  /** The same for a whole row of a list, which folds away. */
  async function removeRow(
    row: HTMLElement,
    what: string,
    action: () => Promise<void>,
    undo: Done['undo'],
  ) {
    const fold = foldAway(row)
    folded.current = fold ? { row, fold } : null
    const removed = await remove(
      what,
      async () => {
        await Promise.all([action(), fold?.finished])
      },
      undo,
    )
    // It is still there, so show it again.
    if (!removed) fold?.end()
  }

  const mealRows = MEALS.flatMap((meal): Row[] => {
    const entries = day?.entries.filter((entry) => entry.meal === meal) ?? []
    if (entries.length === 0) return []
    return [
      {
        key: meal,
        name: t.meals[meal],
        kcal: total(entries).kcal,
        onOpen: () => setDialog(meal),
        onRemove: (row) =>
          removeRow(
            row,
            t.meals[meal],
            () => deleteMeal(entries[0].day, meal),
            () => addToToday(meal, entries),
          ),
      },
    ]
  })

  const activityRow = (activity: Activity): Row => ({
    key: `activity-${activity.id}`,
    name: t.sports[activity.kind],
    detail: `${activity.minutes} min · ${t.intensities[activity.intensity]}`,
    kcal: activity.kcal,
    onOpen: () => setChanging(activity),
    onRemove: (row) =>
      removeRow(
        row,
        t.sports[activity.kind],
        () => deleteActivity(activity.id),
        () => addActivity(activity),
      ),
  })

  const toast = done && (
    <Toast
      key={done.id}
      text={done.text}
      onUndo={async () => {
        steady.current = lists.current?.offsetTop ?? null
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
        canMax={most !== null}
        atMax={fields.kcal === most}
        onMax={() => edit({ kcal: most! })}
        onEditGoal={() => setDialog('goal')}
        onAddFood={() => setDialog('food')}
        onAddActivity={() => setDialog('activity')}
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
        <div ref={lists}>
          <Today title={t.eatenToday} rows={mealRows} busy={busy} fresh={done?.added} />
          {day.activities.length > 0 && (
            <Today
              title={t.activityToday}
              rows={day.activities.map(activityRow)}
              busy={busy}
              fresh={done?.added}
            />
          )}
        </div>
      )}

      {dialog === 'goal' && (
        <GoalDialog
          goal={saved?.goal ?? null}
          body={saved?.body ?? null}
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
      {(dialog === 'activity' || changing) && (
        <ActivityDialog
          activity={changing}
          body={saved?.body ?? null}
          onClose={() => {
            setDialog(null)
            setChanging(null)
          }}
          onSaved={async (activity, newBody) => {
            setDialog(null)
            setChanging(null)
            if (changing) steady.current = lists.current?.offsetTop ?? null
            await load()
            // What is recommended has changed with the goal.
            onEdit({})
            const finish = () => {
              report(
                (changing ? t.changed : t.added)(t.sports[activity.kind]),
                () => (changing ? changeActivity(changing) : deleteActivity(activity.id)),
                activityRow(activity).key,
              )
              // The list is what was looked at, so stay there.
              if (!changing) showRing(false)
            }
            const body = complete(newBody)
            const goal = saved?.next_goal ?? saved?.goal
            const kcal = body && dailyCalories(body)
            if (body && kcal && goal && kcal <= MAX_KCAL && kcal !== Math.round(goal.kcal))
              setNewWeight({ body, goal, then: finish })
            else finish()
          }}
        />
      )}
      {newWeight && (
        <NewGoalDialog
          goal={newWeight.goal}
          body={newWeight.body}
          onClose={() => {
            setNewWeight(null)
            load()
            newWeight.then()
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
            const removed = await remove(
              entry.name,
              () => deleteEntry(entry.id),
              () => addToToday(entry.meal, [entry]),
            )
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
