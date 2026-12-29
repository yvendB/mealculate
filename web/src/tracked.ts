/** Moves a copy of the chosen card into the ring, so it is clear what happened to
    it. A copy, because the card itself is replaced as soon as the day has changed. */
export function flyIntoRing(card: HTMLElement) {
  const ring = document.querySelector('.ring')
  if (!ring || matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const from = card.getBoundingClientRect()
  const to = ring.getBoundingClientRect()
  const copy = card.cloneNode(true) as HTMLElement
  copy.inert = true
  copy.classList.add('flying')
  copy.style.left = `${from.left}px`
  copy.style.top = `${from.top}px`
  copy.style.width = `${from.width}px`
  copy.style.height = `${from.height}px`
  document.body.append(copy)

  const x = to.left + to.width / 2 - (from.left + from.width / 2)
  // The page scrolls to the top at the same time, so aim at where the ring will be.
  const y = to.top + window.scrollY + to.height / 2 - (from.top + from.height / 2)
  copy.animate(
    [
      { transform: 'none', opacity: 1 },
      { opacity: 1, offset: 0.6 },
      { transform: `translate(${x}px, ${y}px) scale(0.1)`, opacity: 0 },
    ],
    { duration: 500, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' },
  ).onfinish = () => copy.remove()
}

/** Scrolls up to the ring and lets it bounce once. */
export function showRing() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })
  if (calm) return
  document
    .querySelector('.ring')
    ?.animate([{ transform: 'none' }, { transform: 'scale(1.07)' }, { transform: 'none' }], {
      duration: 450,
      delay: 250,
      easing: 'ease-out',
    })
}
