const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'
/** The row closes while the red is still spreading. */
const FOLD = { delay: 120, duration: 340 }

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** A row of a list that takes up no space, not even for the gap next to it. */
function folded(row: HTMLElement): Keyframe {
  const gap = getComputedStyle(row.parentElement!).rowGap
  return { height: '0px', marginBottom: `-${gap}`, opacity: 0, overflow: 'hidden' }
}

function unfolded(row: HTMLElement): Keyframe {
  return { height: `${row.offsetHeight}px`, marginBottom: '0px', opacity: 1, overflow: 'hidden' }
}

/**
 * Red spreads over a row from its button, and the row closes up so that the ones
 * below move into its place. It stays closed until the animation is cancelled or
 * the row is gone. undefined if the user does not want animations.
 */
export function foldAway(row: HTMLElement): Animation | undefined {
  if (calm()) return
  const button = row.lastElementChild as HTMLElement
  row.animate(
    [
      { clipPath: `inset(0 0 0 ${button.offsetLeft}px round 16px)`, easing: EASING },
      { clipPath: 'inset(0 0 0 0 round 16px)', offset: 0.6 },
      { clipPath: 'inset(0 0 0 0 round 16px)' },
    ],
    { pseudoElement: '::after', duration: FOLD.delay + FOLD.duration },
  )
  return row.animate([unfolded(row), folded(row)], {
    ...FOLD,
    easing: 'cubic-bezier(0.5, 0, 0.2, 1)',
    fill: 'forwards',
  })
}

/** The opposite, for a row that has just been put into a list. */
export function unfold(row: HTMLElement) {
  if (calm()) return
  row.animate([folded(row), unfolded(row)], { duration: 300, easing: EASING })
}
