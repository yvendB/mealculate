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

/** Sparks fly off the ring, in its colour. More of them to celebrate. */
function throwSparks(ring: HTMLElement, celebrate: boolean) {
  const edge = ring.offsetWidth / 2
  // Not past the side of a phone, because then the page could be scrolled sideways.
  const room = window.innerWidth / 2 - edge - 12
  const waves = celebrate ? 4 : 1
  const perWave = celebrate ? 36 : 24

  for (let i = 0; i < waves * perWave; i++) {
    const wave = Math.floor(i / perWave)
    // Spread evenly, but not so evenly that it looks like a pattern.
    const angle = ((i + Math.random()) / perWave) * 360
    const distance = Math.min((celebrate ? 50 : 25) + Math.random() * (celebrate ? 80 : 40), room)
    const fall = celebrate ? 40 : 15

    const spark = document.createElement('i')
    spark.className = 'spark'
    ring.append(spark)
    spark.animate(
      [
        { transform: `translateY(0) rotate(${angle}deg) translateY(${-edge}px) scale(1)`, opacity: 0 },
        { opacity: 1, offset: 0.1 },
        { opacity: 1, offset: 0.6 },
        {
          transform: `translateY(${fall}px) rotate(${angle}deg) translateY(${-edge - distance}px) scale(0.5)`,
          opacity: 0,
        },
      ],
      {
        duration: (celebrate ? 900 : 600) + Math.random() * 300,
        // When the ring is at its largest.
        delay: 450 + wave * 300 + Math.random() * 80,
        easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)',
      },
    ).onfinish = () => spark.remove()
  }
}

/** Scrolls up to the ring, which bounces once and throws sparks. */
export function showRing(celebrate: boolean) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })
  if (calm) return
  const ring = document.querySelector<HTMLElement>('.ring')
  if (!ring) return
  ring.animate([{ transform: 'none' }, { transform: 'scale(1.07)' }, { transform: 'none' }], {
    duration: 450,
    delay: 250,
    easing: 'ease-out',
  })
  throwSparks(ring, celebrate)
}
