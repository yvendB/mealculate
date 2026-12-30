import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { unfold } from './removed.ts'

/** Removing takes a second tap within 4 seconds. This is what was tapped once. */
export function useConfirming<Key>() {
  const [confirming, setConfirming] = useState<Key | null>(null)
  useEffect(() => {
    if (confirming === null) return
    const timer = setTimeout(() => setConfirming(null), 4000)
    return () => clearTimeout(timer)
  }, [confirming])
  return [confirming, setConfirming] as const
}

/**
 * Rows that are new in a list, or back in it, push the others apart.
 *
 * @param keys of all rows in their order, undefined until they are loaded
 */
export function useUnfold(list: RefObject<HTMLElement | null>, keys?: (string | number)[]) {
  const shown = useRef(keys)
  useLayoutEffect(() => {
    const before = shown.current
    shown.current = keys
    if (!before) return
    const rows = [...(list.current?.children ?? [])] as HTMLElement[]
    unfold(rows.filter((_, index) => keys && !before.includes(keys[index])))
  })
}

/** What has just happened. */
interface Done {
  /** Different every time. */
  id: number
  text: string
  /** The row of what was added, in a list. */
  added?: string
  undo: () => Promise<unknown>
}

/** What the message at the bottom of the screen says, for 6 seconds. */
export function useDone() {
  const [done, setDone] = useState<Done | null>(null)
  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setDone(null), 6000)
    return () => clearTimeout(timer)
  }, [done])

  return {
    done,
    /** "lunch removed" becomes "Lunch removed". */
    report(text: string, undo: Done['undo'], added?: string) {
      setDone({ id: Date.now(), text: text[0].toUpperCase() + text.slice(1), undo, added })
    },
    clear: () => setDone(null),
  }
}
