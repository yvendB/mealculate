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
  suggestion: Suggestion
  budget: Budget
}

export function SuggestionCard({ suggestion, budget }: Props) {
  const macros = [
    { label: 'Carbs', actual: suggestion.carbs_g, target: budget.carbs_g },
    { label: 'Protein', actual: suggestion.protein_g, target: budget.protein_g },
    { label: 'Fat', actual: suggestion.fat_g, target: budget.fat_g },
  ]

  const barTotal = Math.max(suggestion.kcal, budget.kcal)

  return (
    <article className="card">
      <h2>
        {Math.round(suggestion.kcal)} kcal{' '}
        <span className="diff">{difference(suggestion.kcal, budget.kcal)}</span>
      </h2>

      {/* How much of the calorie target each item fills. Empty space on the
          right is what stays unused. */}
      <div className="bar" aria-hidden="true">
        {suggestion.items.map((item) => (
          <span
            key={item.product_id}
            style={{ width: `${(item.kcal / barTotal) * 100}%` }}
          />
        ))}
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
              {target !== null && (
                <span className="diff">{difference(actual, target)}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  )
}
