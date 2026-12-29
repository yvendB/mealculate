import { useEffect, useMemo, useRef, useState } from 'react'
import { addEntry, deleteEntry, type Suggestion } from './api.ts'
import {
  eatenKcal,
  EMPTY,
  type Fields,
  suggestionAsEntry,
  toBudget,
  whatIsLeft,
} from './budget.ts'
import { BudgetForm } from './BudgetForm.tsx'
import { FoodDialog } from './FoodDialog.tsx'
import { GoalDialog } from './GoalDialog.tsx'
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
  const [dialog, setDialog] = useState<'goal' | 'food' | null>(null)

  // The form shows what is left of the goal, unless the user typed something else.
  const left = useMemo(() => whatIsLeft(day), [day])
  const fields = useMemo(() => ({ ...EMPTY, ...left, ...edits }), [left, edits])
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
  const planned = { ...EMPTY, ...left, meal: fields.meal }
  const changed =
    goal !== null &&
    (Object.keys(EMPTY) as (keyof Fields)[]).some((name) => fields[name] !== planned[name])

  /** Go back to what is left of the day. The meal is not part of that. */
  const forgetEdits = () => onEdit(edits.meal ? { meal: edits.meal } : {})

  let message = ''
  if (error) {
    message = error
  } else if (goal && left.kcal === '' && fields.kcal === '') {
    const over = eatenKcal(day!) - Math.round(goal.kcal)
    message = `You have reached your goal for today${over > 0 ? `, ${over} kcal over` : ''}.`
  } else if (fields.kcal === '') {
    message = 'Turn the ring or type in how many calories you have left.'
  } else if (!budget) {
    message = 'Calories can go up to 5000, and macros up to 1000 g.'
  } else if (answer && !answer.suggestions) {
    message = 'Could not get suggestions. Check that the API is running.'
  } else if (answer && suggestions.length === 0) {
    message = `Nothing in your pantry fits ${answer.budget.kcal} kcal for ${answer.budget.meal}. Try another amount or another meal.`
  }

  /** After something was saved in a dialog. */
  function saved() {
    setDialog(null)
    forgetEdits()
    load()
  }

  return (
    <>
      <BudgetForm
        fields={fields}
        onChange={(fieldChange) => onEdit({ ...edits, ...fieldChange })}
        goal={goal}
        loaded={day !== null}
        changed={changed}
        onEditGoal={() => setDialog('goal')}
        onAddFood={() => setDialog('food')}
      />

      {changed && (
        <button type="button" className="button back" onClick={forgetEdits}>
          Back to {left.kcal || 0} kcal left
        </button>
      )}
      <p className="notice" role="status">
        {message}
      </p>
      {budget && answer?.suggestions === null && (
        <button type="button" className="button retry" onClick={retry}>
          Try again
        </button>
      )}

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
                      if (await change(() => addEntry(suggestionAsEntry(suggestion)))) forgetEdits()
                    }
                  : undefined
              }
            />
          ))}
      </section>

      {day && goal && (
        <Today day={day} busy={busy} onRemove={(entry) => change(() => deleteEntry(entry.id))} />
      )}

      {dialog === 'goal' && (
        <GoalDialog goal={goal} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {dialog === 'food' && <FoodDialog onClose={() => setDialog(null)} onSaved={saved} />}
    </>
  )
}
