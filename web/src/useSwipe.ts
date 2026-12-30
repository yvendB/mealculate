import { type PointerEvent, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

/** How far a finger moves (px) before it is clear where it is going. */
const SLOP = 10
/** The edges belong to the system: there Safari goes back and forward. */
const EDGE = 24
/** Faster than this (px per ms), a short swipe is enough to change the page. */
const FLICK = 0.4
/** How long (ms) the pages take to their final place. The same as in index.css. */
const SETTLE = 300

interface Swipe {
  pointer: number
  startX: number
  startY: number
  /** Set as soon as the finger moves sideways and not up or down. */
  active: boolean
  dx: number
  /** The latest moves, for the speed. */
  track: { x: number; time: number }[]
}

/**
 * Changes between pages by swiping sideways. While that happens, the next page is
 * rendered too and both follow the finger, like the mark in the tabs.
 *
 * Positions are written directly to the elements, because rendering the pages for
 * every move would be too slow.
 *
 * @param index the page that is open
 * @param count how many pages there are, 0 to switch swiping off
 */
export function useSwipe(index: number, count: number, onChange: (index: number) => void) {
  const main = useRef<HTMLElement>(null)
  const swipe = useRef<Swipe | null>(null)
  /** Set while the pages slide to their final place. Ends that at once. */
  const settle = useRef<(() => void) | null>(null)
  const timer = useRef(0)
  /** The page that is shown next to another one. */
  const [shown, setShown] = useState<{ from: number; next: number } | null>(null)
  const next = shown?.next ?? null
  // Gone as soon as another page is open, however that happened. Otherwise it would
  // be back when the first one is opened again.
  if (shown && (shown.from !== index || count === 0)) setShown(null)

  function move(dx: number, smooth: boolean, tabs = -dx / main.current!.clientWidth) {
    const root = main.current!
    const width = root.clientWidth
    root.classList.toggle('settling', smooth)
    root.classList.toggle('swiping', !smooth)
    root.style.setProperty('--swipe', `${dx}px`)
    root.style.setProperty('--width', `${width}px`)
    // The next page starts at its top, wherever this one is scrolled to.
    root.style.setProperty('--scrolled', `${document.documentElement.scrollTop}px`)
    root.style.setProperty('--swiped-tabs', String(tabs))
  }

  function reset() {
    clearTimeout(timer.current)
    settle.current = null
    main.current!.classList.remove('settling', 'swiping')
    main.current!.style.removeProperty('--swiped-tabs')
  }

  // Also when a tab was tapped or the back button used in the meantime.
  useLayoutEffect(() => {
    swipe.current = null
    reset()
    return () => clearTimeout(timer.current)
  }, [index, count])

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    // A second finger.
    if (!event.isPrimary) return
    settle.current?.()
    if (swipe.current?.active) {
      // The end of the last swipe never arrived.
      reset()
      setShown(null)
    }
    swipe.current = null
    if (count === 0 || event.pointerType !== 'touch') return
    const target = event.target as Element
    if (
      event.clientX < EDGE ||
      event.clientX > window.innerWidth - EDGE ||
      // A message is not inside of the page, but React passes its events on.
      !event.currentTarget.contains(target) ||
      target.closest('dialog, .tabs, .ring, .results')
    )
      return
    swipe.current = {
      pointer: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      dx: 0,
      track: [],
    }
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const now = swipe.current
    if (!now || event.pointerId !== now.pointer) return
    now.track.push({ x: event.clientX, time: event.timeStamp })
    const x = event.clientX - now.startX
    const y = event.clientY - now.startY

    if (!now.active) {
      if (Math.max(Math.abs(x), Math.abs(y)) < SLOP) return
      if (Math.abs(x) <= Math.abs(y)) {
        swipe.current = null
        return
      }
      now.active = true
      // From here, so that the page does not jump.
      now.startX = event.clientX
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }

    const neighbour = x < 0 ? index + 1 : index - 1
    const exists = neighbour >= 0 && neighbour < count
    // There is nothing behind the first and the last page, so they give in only a little.
    now.dx = exists ? x : x / 5
    if (x !== 0 && next !== (exists ? neighbour : null))
      flushSync(() => setShown(exists ? { from: index, next: neighbour } : null))
    if (exists) move(now.dx, false)
    else move(now.dx, false, 0) // The mark stays inside of the tabs.
  }

  function onPointerEnd(event: PointerEvent<HTMLElement>) {
    const now = swipe.current
    if (!now || event.pointerId !== now.pointer) return
    swipe.current = null
    if (!now.active) return

    const width = main.current!.clientWidth
    // Only the end counts: a finger that rested before it was lifted is not a flick.
    const recent = now.track.filter(({ time }) => event.timeStamp - time < 100)
    const speed =
      recent.length > 1
        ? (recent.at(-1)!.x - recent[0].x) / Math.max(event.timeStamp - recent[0].time, 1)
        : 0
    const direction = Math.sign(now.dx)
    const far = Math.abs(now.dx) > width * 0.4 && speed * direction > -FLICK
    const change =
      event.type === 'pointerup' && next !== null && (far || speed * direction > FLICK)

    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    move(change ? direction * width : 0, true)
    timer.current = window.setTimeout(() => settle.current?.(), calm ? 0 : SETTLE)
    settle.current = () => {
      clearTimeout(timer.current)
      settle.current = null
      if (change) onChange(next)
      else {
        reset()
        setShown(null)
      }
    }
  }

  return {
    /** The page next to the open one, while it can be seen. */
    next,
    /** For the element around the pages and the tabs. */
    handlers: {
      ref: main,
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
    },
  }
}
