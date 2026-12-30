import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type Day, type Entry, type Meal, MEALS } from './api.ts'
import { total } from './budget.ts'
import { Icon } from './Icon.tsx'
import { useTexts } from './language.ts'
import { unfold } from './removed.ts'

interface Props {
  day: Day
  busy: boolean
  /** Something was just added to this meal. */
  fresh?: Meal
  onOpen: (meal: Meal) => void
  /** Gets the entries of one meal, and its row in the list. */
  onRemove: (entries: Entry[], row: HTMLElement) => void
}

/** The meals of today. Tapping one shows what it consisted of. */
export function Today({ day, busy, fresh, onOpen, onRemove }: Props) {
  const t = useTexts()
  // Removing a meal takes a second tap on the same button, within 4 seconds.
  const [confirming, setConfirming] = useState<Meal | null>(null)
  // How wide the button has to be for its question. CSS cannot animate to `auto`.
  const [asking, setAsking] = useState(0)
  useEffect(() => {
    if (!confirming) return
    const timer = setTimeout(() => setConfirming(null), 4000)
    return () => clearTimeout(timer)
  }, [confirming])

  const meals = MEALS.map((meal) => ({
    meal,
    entries: day.entries.filter((entry) => entry.meal === meal),
  })).filter(({ entries }) => entries.length > 0)

  // A meal that is new in the list, or back in it, pushes the others apart.
  const list = useRef<HTMLUListElement>(null)
  const shown = useRef(meals.map(({ meal }) => meal))
  useLayoutEffect(() => {
    const before = shown.current
    shown.current = meals.map(({ meal }) => meal)
    meals.forEach(({ meal }, index) => {
      if (!before.includes(meal)) unfold(list.current!.children[index] as HTMLElement)
    })
  })

  return (
    <section className="today" aria-label={t.eatenToday}>
      <h2>
        {t.eatenToday} <small>{Math.round(total(day.entries).kcal)} kcal</small>
      </h2>
      {meals.length === 0 && <p>{t.nothingYet}</p>}
      <ul className="products" ref={list}>
        {meals.map(({ meal, entries }) => (
          <li key={meal} className={meal === fresh ? 'fresh' : ''}>
            <button type="button" className="product" onClick={() => onOpen(meal)}>
              <span className="name">{t.meals[meal]}</span>{' '}
              <span>{Math.round(total(entries).kcal)} kcal</span>
            </button>
            <button
              type="button"
              className={confirming === meal ? 'trash confirming' : 'trash'}
              aria-label={(confirming === meal ? t.reallyRemove : t.remove)(t.meals[meal])}
              disabled={busy}
              style={{ '--asking': `${asking}px` } as CSSProperties}
              onClick={({ currentTarget: button }) => {
                if (confirming !== meal) {
                  setAsking(button.querySelector('span')!.offsetWidth)
                  return setConfirming(meal)
                }
                setConfirming(null)
                onRemove(entries, button.closest('li')!)
              }}
            >
              {/* Both are always there, so that one can fade into the other. */}
              <Icon path="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
              <span>{t.removeShort}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
