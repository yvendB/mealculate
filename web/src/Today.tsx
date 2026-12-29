import { type Day, type Meal, MEALS } from './api.ts'
import { total } from './budget.ts'

interface Props {
  day: Day
  onOpen: (meal: Meal) => void
}

/** The meals of today. Tapping one shows what it consisted of. */
export function Today({ day, onOpen }: Props) {
  const meals = MEALS.map((meal) => ({
    meal,
    entries: day.entries.filter((entry) => entry.meal === meal),
  })).filter(({ entries }) => entries.length > 0)

  return (
    <section className="today" aria-label="Eaten today">
      <h2>
        Eaten today <small>{Math.round(total(day.entries).kcal)} kcal</small>
      </h2>
      {meals.length === 0 && <p>Nothing yet.</p>}
      <ul className="products">
        {meals.map(({ meal, entries }) => (
          <li key={meal}>
            <button type="button" className="product" onClick={() => onOpen(meal)}>
              <span className="name">{meal}</span>{' '}
              <span>{Math.round(total(entries).kcal)} kcal</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
