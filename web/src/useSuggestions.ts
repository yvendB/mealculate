import { useEffect, useRef } from 'react'
import { fetchSuggestions, type Budget, type Suggestion } from './api.ts'
import { useKept } from './useKept.ts'

interface Answer {
  budget: Budget
  /** null if the request failed. */
  suggestions: Suggestion[] | null
}

/**
 * Keeps the suggestions in step with the budget while it changes.
 *
 * Only one request runs at a time. When it comes back and the budget has moved
 * on, the next one starts with the newest budget and everything in between is
 * skipped. So dragging the ring cannot flood the API, and an old answer can
 * never overwrite a newer one.
 */
export function useSuggestions(budget: Budget | null) {
  const [answer, setAnswer] = useKept<Answer>('suggestions')
  const running = useRef(false)

  useEffect(() => {
    if (!budget || running.current || answer?.budget === budget) return
    running.current = true
    fetchSuggestions(budget)
      .catch(() => null)
      .then((suggestions) => {
        running.current = false
        // Runs this effect again, which picks up a newer budget if there is one.
        setAnswer({ budget, suggestions })
      })
  }, [budget, answer, setAnswer])

  return { answer, retry: () => setAnswer(null) }
}
