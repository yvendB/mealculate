import type { Day, Entry } from './api.ts'
import { eatenKcal } from './budget.ts'

function macroText({ carbs_g, protein_g, fat_g }: Entry): string {
  if (carbs_g === null || protein_g === null || fat_g === null) return 'macros not known'
  return `${Math.round(carbs_g)} g carbs, ${Math.round(protein_g)} g protein, ${Math.round(fat_g)} g fat`
}

interface Props {
  day: Day
  busy: boolean
  onRemove: (entry: Entry) => void
}

/** Everything eaten today. */
export function Today({ day, busy, onRemove }: Props) {
  return (
    <section className="today" aria-label="Eaten today">
      <h2>
        Eaten today <small>{eatenKcal(day)} kcal</small>
      </h2>
      {day.entries.length === 0 && <p>Nothing yet.</p>}
      <ul className="products">
        {day.entries.map((entry) => (
          <li key={entry.id}>
            <div className="product">
              <span className="name">{entry.name}</span>
              <span className="detail">
                {Math.round(entry.kcal)} kcal · {macroText(entry)}
              </span>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label={`Remove ${entry.name}`}
              disabled={busy}
              onClick={() => onRemove(entry)}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
