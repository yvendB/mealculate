import { type PointerEvent, useEffect, useRef } from 'react'

/** How long (ms) a finger has to stay, and how far (px) it may move meanwhile. */
const HOLD = 500
const SLOP = 10

/** Tells a long press on an element from a tap. */
export function useLongPress<Item>(onLongPress: (item: Item) => void) {
  const timer = useRef(0)
  const start = useRef({ x: 0, y: 0 })
  /** Set until the click that the browser sends after a long press. */
  const long = useRef(false)
  const stop = () => clearTimeout(timer.current)
  useEffect(() => stop, [])

  return (item: Item, onTap: () => void) => ({
    onPointerDown(event: PointerEvent) {
      stop()
      long.current = false
      if (!event.isPrimary || event.button !== 0) return
      start.current = { x: event.clientX, y: event.clientY }
      timer.current = window.setTimeout(() => {
        long.current = true
        onLongPress(item)
      }, HOLD)
    },
    onPointerMove(event: PointerEvent) {
      const { x, y } = start.current
      if (Math.hypot(event.clientX - x, event.clientY - y) > SLOP) stop()
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    onClick() {
      if (!long.current) onTap()
      long.current = false
    },
  })
}
