import { useMemo, useRef } from 'react'
import { type Fields, toBudget } from './budget.ts'
import { BudgetForm } from './BudgetForm.tsx'
import { SuggestionCard } from './SuggestionCard.tsx'
import { useSlide } from './useSlide.ts'
import { useSuggestions } from './useSuggestions.ts'

interface Props {
  fields: Fields
  onChange: (fields: Fields) => void
}

/** The start page: set what is left of the day, get meals that fit. */
export function Planner({ fields, onChange }: Props) {
  const budget = useMemo(() => toBudget(fields), [fields])
  const { answer, retry } = useSuggestions(budget)

  const list = useRef<HTMLElement>(null)
  useSlide(list, answer)

  const suggestions = (budget && answer?.suggestions) || []

  let message = ''
  if (fields.kcal === '') {
    message = 'Turn the ring or type in how many calories you have left.'
  } else if (!budget) {
    message = 'Calories can go up to 5000, and macros up to 1000 g.'
  } else if (answer && !answer.suggestions) {
    message = 'Could not get suggestions. Check that the API is running.'
  } else if (answer && suggestions.length === 0) {
    message = `Nothing in your pantry fits ${answer.budget.kcal} kcal for ${answer.budget.meal}. Try another amount or another meal.`
  }

  return (
    <>
      <BudgetForm fields={fields} onChange={onChange} />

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
          suggestions.map((suggestion, index) => (
            <SuggestionCard
              key={suggestion.items.map((item) => item.product_id).join('+')}
              rank={index + 1}
              suggestion={suggestion}
              budget={answer.budget}
            />
          ))}
      </section>
    </>
  )
}
