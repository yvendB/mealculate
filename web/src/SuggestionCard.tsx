import type { Budget, Item, Suggestion } from './api.ts'

/** How far a value is from its target, as a coloured tag. */
function Difference({ off, children }: { off: number; children: string }) {
  const direction = off > 0 ? 'over' : off < 0 ? 'under' : ''
  return <span className={`diff ${direction}`}>{children}</span>
}

/** "4 kcal over", "19 kcal under", "On target" */
function kcalText(off: number): string {
  if (off === 0) return 'On target'
  return `${Math.abs(off)} kcal ${off > 0 ? 'over' : 'under'}`
}

/** "+2 g", "−2 g", "±0 g" */
function gramsText(off: number): string {
  const sign = off > 0 ? '+' : off < 0 ? '−' : '±'
  return `${sign}${Math.abs(off)} g`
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
  selected: boolean
  onSelect: () => void
  /** Tracks the meal. Without a daily goal there is nothing to track, so no button. */
  onChoose?: () => void
  busy: boolean
}

export function SuggestionCard(props: Props) {
  const { suggestion, budget, selected, onSelect, onChoose, busy } = props
  const macros = [
    { label: 'Carbs', actual: suggestion.carbs_g, target: budget.carbs_g },
    { label: 'Protein', actual: suggestion.protein_g, target: budget.protein_g },
    { label: 'Fat', actual: suggestion.fat_g, target: budget.fat_g },
  ]

  const kcalOff = Math.round(suggestion.kcal) - Math.round(budget.kcal)

  // The target sits at 95% of the bar, which leaves room to show going over.
  // For small budgets that is not enough room, so the bar grows to fit.
  const barKcal = Math.max(budget.kcal / 0.95, suggestion.kcal)
  const percent = (kcal: number) => `${(kcal / barKcal) * 100}%`

  return (
    <article
      className={selected ? 'card selected' : 'card'}
      data-key={suggestion.items.map((item) => item.product_id).join('+')}
    >
      <div className="total">
        <h2>
          {Math.round(suggestion.kcal)} <small>kcal</small>
        </h2>
        <Difference off={kcalOff}>{kcalText(kcalOff)}</Difference>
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
        {macros.map(({ label, actual, target }) => {
          const off = target === null ? null : Math.round(actual) - Math.round(target)
          return (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                {Math.round(actual)} g
                {off !== null && (
                  <>
                    {' '}
                    <Difference off={off}>{gramsText(off)}</Difference>
                  </>
                )}
              </dd>
            </div>
          )
        })}
      </dl>

      <button
        type="button"
        className="select"
        aria-pressed={selected}
        aria-label={`Select ${suggestion.items.map((item) => item.name).join(', ')}`}
        onClick={onSelect}
      />

      {selected && onChoose && (
        <button type="button" className="button choose" disabled={busy} onClick={onChoose}>
          Choose this meal
        </button>
      )}
    </article>
  )
}
