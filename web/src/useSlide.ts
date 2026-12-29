import { useLayoutEffect, useRef, type RefObject } from 'react'

/** Cards start at most this far (px) from their new place. Otherwise the best
 * match would be off screen for most of the time while the ring is turning. */
const MAX_SLIDE = 60

function limit(distance: number): number {
  return Math.max(-MAX_SLIDE, Math.min(MAX_SLIDE, distance))
}

/**
 * Lets the children of a list slide to their new place when the order changes.
 *
 * The browser has already put them in the new place when this runs, so each one
 * is first shown shifted towards its old place and then moved over. Children need a
 * `data-key`, which tells us where the same card was before.
 */
export function useSlide(list: RefObject<HTMLElement | null>, items: unknown) {
  const places = useRef(new Map<string, { x: number; y: number }>())

  useLayoutEffect(() => {
    const before = places.current
    places.current = new Map()
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

    for (const card of list.current?.querySelectorAll<HTMLElement>('[data-key]') ?? []) {
      const key = card.dataset.key!
      const now = { x: card.offsetLeft, y: card.offsetTop }
      const old = before.get(key)
      places.current.set(key, now)

      if (calm || (old && old.x === now.x && old.y === now.y)) continue
      card.animate(
        old
          ? [
              { transform: `translate(${limit(old.x - now.x)}px, ${limit(old.y - now.y)}px)` },
              { transform: 'none' },
            ]
          : [{ opacity: 0.5 }, { opacity: 1 }],
        { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      )
    }

    // The best match is always the first card, so bring it back into view. No
    // smooth scrolling: the next answer would interrupt it halfway.
    list.current?.scrollTo({ left: 0 })
  }, [list, items])
}
