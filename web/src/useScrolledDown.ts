import { useLayoutEffect, useState } from 'react'

/** How far to scroll (px) before it counts, so that a resting finger changes nothing. */
const SLOP = 10

/**
 * Whether the page was last scrolled down and not up. Starts again when another
 * page is open, and is never true at the top.
 */
export function useScrolledDown(page: number) {
  const [down, setDown] = useState(false)

  // Before the next page is painted, so that its tabs are never small.
  useLayoutEffect(() => {
    const root = document.documentElement
    let isDown = false
    /** The furthest point in the current direction. */
    let turn = 0

    function onScroll() {
      // iOS bounces at both ends. The way back from there is not scrolling up.
      const end = root.scrollHeight - root.clientHeight
      const y = Math.max(0, Math.min(root.scrollTop, end))
      turn = isDown ? Math.max(turn, y) : Math.min(turn, y)
      if (y > 0 && Math.abs(y - turn) < SLOP) return
      isDown = y > turn
      turn = y
      setDown(isDown)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      setDown(false)
    }
  }, [page])

  return down
}
