import { useState } from 'react'
import { fetchSuggestions, type Budget, type Suggestion } from './api.ts'
import { BudgetForm } from './BudgetForm.tsx'
import { Shelf } from './Shelf.tsx'
import { SuggestionCard } from './SuggestionCard.tsx'

// Exactly one of these is true at any time, so one value describes them all.
type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'done'; budget: Budget; suggestions: Suggestion[] }

export default function App() {
  const [state, setState] = useState<State>({ status: 'idle' })

  async function findMeals(budget: Budget) {
    setState({ status: 'loading' })
    try {
      const suggestions = await fetchSuggestions(budget)
      setState({ status: 'done', budget, suggestions })
    } catch {
      setState({ status: 'error' })
    }
  }

  return (
    <main>
      <header>
        <h1>WhatFits?</h1>
        <BudgetForm busy={state.status === 'loading'} onSubmit={findMeals} />
      </header>

      <section className="results" aria-live="polite">
        {state.status === 'idle' && (
          <div className="intro">
            <Shelf />
            <p>Enter what is left for today and get meals from your own pantry.</p>
          </div>
        )}
        {state.status === 'error' && (
          <p className="notice">
            Could not get suggestions. Check that the API is running, then try again.
          </p>
        )}
        {state.status === 'done' && state.suggestions.length === 0 && (
          <p className="notice">
            Nothing in your pantry fits {state.budget.kcal} kcal for{' '}
            {state.budget.meal}. Try another amount or another meal.
          </p>
        )}
        {state.status === 'done' &&
          state.suggestions.map((suggestion) => (
            <SuggestionCard
              key={suggestion.items.map((item) => item.product_id).join('+')}
              suggestion={suggestion}
              budget={state.budget}
            />
          ))}
      </section>
    </main>
  )
}
