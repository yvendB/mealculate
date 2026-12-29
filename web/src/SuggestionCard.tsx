import type { Budget, Item, Suggestion } from './api.ts'
import { MealContent } from './MealContent.tsx'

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

  return (
    <article
      className={selected ? 'card selected' : 'card'}
      data-key={suggestion.items.map((item) => item.product_id).join('+')}
    >
      <MealContent
        total={suggestion}
        budget={budget}
        items={suggestion.items.map((item) => ({
          ...item,
          id: item.product_id,
          note: packNote(item),
        }))}
      />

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
