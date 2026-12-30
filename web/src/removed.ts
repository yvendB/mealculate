const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'
/** The row closes while the red is still spreading. */
const FOLD = { delay: 120, duration: 340 }

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Everything below the first of these rows, and how far (px) it moves up without them. */
function below(rows: HTMLElement[]) {
  const [first] = rows
  const gap = parseFloat(getComputedStyle(first.parentElement!).rowGap) || 0
  const elements: { element: Element; distance: number }[] = []
  let distance = 0
  for (const start of [first.previousElementSibling, first.closest('section')])
    for (
      let next = start ? start.nextElementSibling : first;
      next;
      next = next.nextElementSibling
    ) {
      elements.push({ element: next, distance })
      if (rows.includes(next as HTMLElement)) distance += (next as HTMLElement).offsetHeight + gap
    }
  return elements
}

export interface Fold {
  /** When the row is closed. */
  finished: Promise<unknown>
  /** Puts everything where the layout has it. */
  end: () => void
}

/**
 * Red spreads over rows of one list from their buttons, and the rows close while
 * everything below moves up. undefined if the user does not want animations.
 *
 * This only looks like it: the layout stays the same until the rows are really gone,
 * and `end` has to be called then. Animating the height instead means a new layout
 * for every frame, and on a phone that is not smooth.
 *
 * @param rows in the order of the list, at least one
 */
export function foldAway(rows: HTMLElement[]): Fold | undefined {
  if (calm()) return
  keepHeight(rows[0].closest<HTMLElement>('.page'))
  const moved = below(rows)
  const close = { ...FOLD, easing: 'cubic-bezier(0.5, 0, 0.2, 1)', fill: 'forwards' } as const

  const animations = [
    ...rows.map((row) => {
      row.dataset.removing = ''
      const button = row.lastElementChild as HTMLElement
      return row.animate(
        [{ transform: `translateX(${button.offsetLeft}px)` }, { transform: 'none' }],
        { pseudoElement: '::after', duration: 280, easing: EASING },
      )
    }),
    ...moved.map(({ element, distance }) => {
      const up = `translateY(${-distance}px)`
      return element.animate(
        rows.includes(element as HTMLElement)
          ? [
              { transform: 'none', opacity: 1 },
              { transform: `${up} scaleY(0)`, opacity: 0 },
            ]
          : [{ transform: 'none' }, { transform: up }],
        close,
      )
    }),
  ]
  return {
    finished: Promise.all(animations.map(({ finished }) => finished)),
    end() {
      for (const row of rows) delete row.dataset.removing
      for (const animation of animations) animation.cancel()
    },
  }
}

/** The opposite, for rows that have just been put into a list. */
export function unfold(rows: HTMLElement[]) {
  if (calm() || rows.length === 0) return
  const timing = { duration: 300, easing: EASING }
  for (const row of rows) row.animate([{ opacity: 0 }, { opacity: 1 }], timing)
  for (const { element, distance } of below(rows))
    if (distance > 0)
      element.animate([{ transform: `translateY(${-distance}px)` }, { transform: 'none' }], timing)
}

let kept: HTMLElement | null = null

/**
 * Keeps a page as high as it is. If it got shorter while its end is on the screen,
 * the browser would have to scroll, and everything would jump down.
 */
function keepHeight(page: HTMLElement | null) {
  if (!page) return
  kept = page
  page.style.minHeight = `${page.offsetHeight}px`
  // Adding the same function again does nothing.
  window.addEventListener('scroll', giveBack, { passive: true })
}

/** The empty space at the end goes away as soon as it is scrolled out of sight. */
function giveBack() {
  if (!kept?.isConnected) {
    kept = null
    window.removeEventListener('scroll', giveBack)
    return
  }
  const visible = window.innerHeight - kept.getBoundingClientRect().top
  // The page ends above the tabs, so this leaves a little more than is needed.
  if (visible < parseFloat(kept.style.minHeight)) kept.style.minHeight = `${visible}px`
}
