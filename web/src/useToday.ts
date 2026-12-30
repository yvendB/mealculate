import { useCallback, useEffect, useState } from 'react'
import { type Day, fetchToday } from './api.ts'
import { useKept } from './useKept.ts'

/** The goal and what was eaten today. null until it has loaded. */
export function useToday() {
  const [day, setDay] = useKept<Day>('day')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    () =>
      fetchToday().then(
        (loaded) => {
          setDay(loaded)
          setError('')
        },
        (reason: Error) => setError(reason.message),
      ),
    [setDay],
  )

  useEffect(() => {
    load()
    // On a phone the page can stay open for days. Coming back to it may be on a
    // new day, or after adding something on another device.
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  /** Saves a change and loads the day again. False if that did not work. One at
      a time, so tapping twice does not add a meal twice. */
  async function change(action: () => Promise<unknown>): Promise<boolean> {
    if (busy) return false
    setBusy(true)
    try {
      await action()
      await load()
      return true
    } catch (reason) {
      setError((reason as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }

  return { day, error, busy, load, change }
}
