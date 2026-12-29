import type { Budget, Item, Suggestion } from './api.ts'

/** "+4", "−19", "±0": how far a value is from its target. */
function difference(actual: number, target: number): string {
  const rounded = Math.round(actual) - target
  if (rounded === 0) return '±0'
  return rounded > 0 ? `+${rounded}` : `−${-rounded}`
}

function packNote(item: Item): string | null {
  const leftover = Math.round(item.leftover_g)
  if (item.finishes_open_pack) {
    return leftover > 0
      ? `Uses up the open pack and opens a new one, ${leftover} g left`
      : 'Uses up the open pack'
  }
  return leftover > 0 ? `${leftover} g left open` : null
}

interface Props {
  rank: number
  suggestion: Suggestion
  budget: Budget
}

export function SuggestionCard({ rank, suggestion, budget }: Props) {
  const macros = [
    { label: 'Carbs', actual: suggestion.carbs_g, target: budget.carbs_g },
    { label: 'Protein', actual: suggestion.protein_g, target: budget.protein_g },
    { label: 'Fat', actual: suggestion.fat_g, target: budget.fat_g },
  ]

  // The target sits at 95% of the bar, which leaves room to show going over.
  // For small budgets that is not enough room, so the bar grows to fit.
  const barKcal = Math.max(budget.kcal / 0.95, suggestion.kcal)
  const percent = (kcal: number) => `${(kcal / barKcal) * 100}%`

  return (
    <article className="card">
      <div className="total">
        <span className="rank">{rank}</span>
        <h2>{Math.round(suggestion.kcal)} kcal</h2>
        <span>{difference(suggestion.kcal, budget.kcal)}</span>
      </div>

      {/* How much each item adds, with a line where the calorie target is. */}
      <div className="bar" aria-hidden="true">
        {suggestion.items.map((item) => (
          <span key={item.product_id} style={{ width: percent(item.kcal) }} />
        ))}
        <i style={{ left: percent(budget.kcal) }} />
      </div>

      <ul>
        {suggestion.items.map((item) => {
          const note = packNote(item)
          return (
            <li key={item.product_id}>
              <span className="name">{item.name}</span>
              <span className="amount">{item.amount}</span>
              {note && <span className="note">{note}</span>}
            </li>
          )
        })}
      </ul>

      <dl>
        {macros.map(({ label, actual, target }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {Math.round(actual)} g{' '}
              {target !== null && difference(actual, target)}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  )
}
