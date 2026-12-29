import { useEffect, useMemo, useRef, useState } from 'react'
import { addToToday, deleteEntry, deleteMeal, type Meal, type Suggestion } from './api.ts'
import { EMPTY, type Fields, nextMeal, recommended, toBudget } from './budget.ts'
import { BudgetForm } from './BudgetForm.tsx'
import { FoodDialog } from './FoodDialog.tsx'
import { GoalDialog } from './GoalDialog.tsx'
import { MealDialog } from './MealDialog.tsx'
import { SuggestionCard } from './SuggestionCard.tsx'
import { Today } from './Today.tsx'
import { useSlide } from './useSlide.ts'
import { useSuggestions } from './useSuggestions.ts'
import { useToday } from './useToday.ts'

interface Props {
  edits: Partial<Fields>
  onEdit: (edits: Partial<Fields>) => void
}

/** The start page: see what is left of the day, get meals that fit, track them. */
export function Planner({ edits, onEdit }: Props) {
  const { day, error, busy, load, change } = useToday()
  const [dialog, setDialog] = useState<'goal' | 'food' | Meal | null>(null)

  // The form shows what is recommended for the meal, unless the user typed
  // something else.
  const meal = edits.meal ?? nextMeal(day)
  const planned = useMemo(() => ({ ...EMPTY, ...recommended(day, meal), meal }), [day, meal])
  const fields = useMemo(() => ({ ...planned, ...edits }), [planned, edits])
  const budget = useMemo(() => toBudget(fields), [fields])
  const { answer, retry } = useSuggestions(budget)
  const [selected, setSelected] = useState<Suggestion | null>(null)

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

  function edit(change: Partial<Fields>) {
    // Another meal comes with its own recommendation.
    onEdit(change.meal && goal ? change : { ...edits, ...change })
  }

  const openMeal = dialog !== 'goal' && dialog !== 'food' ? dialog : null
  const eaten = day?.entries.filter((entry) => entry.meal === openMeal) ?? []

  let message = ''
  if (error) {
    message = error
  } else if (fields.kcal === '') {
    // The ring says it all.
  } else if (!budget) {
    message = 'Calories can go up to 5000, and macros up to 1000 g.'
  } else if (answer && !answer.suggestions) {
    message = 'Could not get suggestions. Check that the API is running.'
  } else if (answer && suggestions.length === 0) {
    message = `Nothing in your pantry fits ${answer.budget.kcal} kcal for ${answer.budget.meal}. Try another amount or another meal.`
  }

  /** After something was saved in a dialog. The form goes on to the next meal. */
  function saved() {
    setDialog(null)
    onEdit({})
    load()
  }

  return (
    <>
      <BudgetForm
        fields={fields}
        onChange={edit}
        day={day}
        changed={changed}
        onReset={() => onEdit({ meal })}
        onEditGoal={() => setDialog('goal')}
        onAddFood={() => setDialog('food')}
      />

      <p className="notice" role="status">
        {message}
      </p>
      {budget && answer?.suggestions === null && (
        <button type="button" className="button retry" onClick={retry}>
          Try again
        </button>
      )}

      {suggestions.length > 0 && <h2 className="results-title">Choose your meal</h2>}
      <section className="results" aria-label="Suggestions" tabIndex={0} ref={list}>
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
                  ? async () => {
                      const { meal } = answer.budget
                      if (await change(() => addToToday(meal, suggestion.items))) onEdit({})
                    }
                  : undefined
              }
            />
          ))}
      </section>

      {day && goal && (
        <Today
          day={day}
          busy={busy}
          onOpen={setDialog}
          onRemove={([{ day, meal }]) => change(() => deleteMeal(day, meal))}
        />
      )}

      {dialog === 'goal' && (
        <GoalDialog goal={goal} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {dialog === 'food' && (
        <FoodDialog meal={fields.meal} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {openMeal && eaten.length > 0 && (
        <MealDialog
          meal={openMeal}
          entries={eaten}
          error={error}
          busy={busy}
          onRemove={async (entry) => {
            const removed = await change(() => deleteEntry(entry.id))
            if (removed && eaten.length === 1) setDialog(null)
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  )
}
