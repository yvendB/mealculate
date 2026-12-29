import { useEffect, useState } from 'react'
import { type Day, type Entry, type Meal, MEALS } from './api.ts'
import { total } from './budget.ts'
import { Icon } from './Icon.tsx'
import { useTexts } from './language.ts'

interface Props {
  day: Day
  busy: boolean
  /** Something was just added to this meal. */
  fresh?: Meal
  onOpen: (meal: Meal) => void
  /** Gets the entries of one meal. */
  onRemove: (entries: Entry[]) => void
}

/** The meals of today. Tapping one shows what it consisted of. */
export function Today({ day, busy, fresh, onOpen, onRemove }: Props) {
  const t = useTexts()
  // Removing a meal takes a second tap on the same button, within 4 seconds.
  const [confirming, setConfirming] = useState<Meal | null>(null)
  useEffect(() => {
    if (!confirming) return
    const timer = setTimeout(() => setConfirming(null), 4000)
    return () => clearTimeout(timer)
  }, [confirming])

  const meals = MEALS.map((meal) => ({
    meal,
    entries: day.entries.filter((entry) => entry.meal === meal),
  })).filter(({ entries }) => entries.length > 0)

  return (
    <section className="today" aria-label={t.eatenToday}>
      <h2>
        {t.eatenToday} <small>{Math.round(total(day.entries).kcal)} kcal</small>
      </h2>
      {meals.length === 0 && <p>{t.nothingYet}</p>}
      <ul className="products">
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
              onClick={() => {
                if (confirming !== meal) return setConfirming(meal)
                setConfirming(null)
                onRemove(entries)
              }}
            >
              {confirming === meal ? (
                t.removeShort
              ) : (
                <Icon path="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
