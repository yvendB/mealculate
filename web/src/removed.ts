const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'
/** The row closes while the red is still spreading. */
const FOLD = { delay: 120, duration: 340 }

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Everything that moves up when this row of a list is gone, and how far (px). */
function below(row: HTMLElement) {
  const elements: Element[] = []
  for (const start of [row, row.closest('section')!])
    for (let next = start.nextElementSibling; next; next = next.nextElementSibling)
      elements.push(next)
  const gap = parseFloat(getComputedStyle(row.parentElement!).rowGap) || 0
  return { elements, distance: row.offsetHeight + gap }
}

export interface Fold {
  /** When the row is closed. */
  finished: Promise<unknown>
  /** Puts everything where the layout has it. */
  end: () => void
}

/**
 * Red spreads over a row from its button, and the row closes while everything below
 * moves up. undefined if the user does not want animations.
 *
 * This only looks like it: the layout stays the same until the row is really gone,
 * and `end` has to be called then. Animating the height instead means a new layout
 * for every frame, and on a phone that is not smooth.
 */
export function foldAway(row: HTMLElement): Fold | undefined {
  if (calm()) return
  keepHeight(row.closest<HTMLElement>('.page'))
  row.dataset.removing = ''
  const button = row.lastElementChild as HTMLElement
  const { elements, distance } = below(row)
  const close = { ...FOLD, easing: 'cubic-bezier(0.5, 0, 0.2, 1)', fill: 'forwards' } as const

  const animations = [
    row.animate([{ transform: `translateX(${button.offsetLeft}px)` }, { transform: 'none' }], {
      pseudoElement: '::after',
      duration: 280,
      easing: EASING,
    }),
    row.animate([{ transform: 'none', opacity: 1 }, { transform: 'scaleY(0)', opacity: 0 }], close),
    ...elements.map((element) =>
      element.animate(
        [{ transform: 'none' }, { transform: `translateY(${-distance}px)` }],
        close,
      ),
    ),
  ]
  return {
    finished: Promise.all(animations.map(({ finished }) => finished)),
    end() {
      delete row.dataset.removing
      for (const animation of animations) animation.cancel()
    },
  }
}

/** The opposite, for a row that has just been put into a list. */
export function unfold(row: HTMLElement) {
  if (calm()) return
  const { elements, distance } = below(row)
  const timing = { duration: 300, easing: EASING }
  row.animate([{ opacity: 0 }, { opacity: 1 }], timing)
  for (const element of elements)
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
