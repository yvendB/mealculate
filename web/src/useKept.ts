import { useCallback, useState } from 'react'

let kept = new Map<string, unknown>()

/** Has to be called when the account changes. */
export function forget() {
  // A new one, because an answer for the last account may still be on its way.
  kept = new Map()
}

/** Loads something before its page is opened for the first time. */
export async function preload(name: string, load: () => Promise<object>) {
  const store = kept
  const value = await load().catch(() => null)
  // The page may have been faster, and then it has the newer value.
  if (value && !store.has(name)) store.set(name, value)
}

/**
 * Like useState, but a page that is opened again starts with the last value. So it is
 * complete right away, and what has changed in the meantime is loaded behind it.
 */
export function useKept<T extends object>(name: string): [T | null, (value: T | null) => void] {
  const [store] = useState(() => kept)
  const [value, setValue] = useState((store.get(name) as T | undefined) ?? null)

  const keep = useCallback(
    (next: T | null) => {
      store.set(name, next)
      setValue(next)
    },
    [store, name],
  )
  return [value, keep]
}
