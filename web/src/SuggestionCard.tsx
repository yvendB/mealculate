import type { Budget, Item, Suggestion } from './api.ts'
import { useTexts } from './language.ts'
import { MealContent } from './MealContent.tsx'
import type { Texts } from './texts/en.ts'
import { foodWeight, type Units, useUnits } from './units.ts'

function packNote(item: Item, units: Units, t: Texts): string | null {
  const grams = Math.round(item.leftover_g)
  const leftover = foodWeight(grams, units, t)
  if (item.finishes_open_pack) {
    return grams > 0 ? t.finishesAndOpensPack(leftover) : t.finishesPack
  }
  return grams > 0 ? t.leftOpen(leftover) : null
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
  const t = useTexts()
  const { suggestion, budget, selected, onSelect, onChoose, busy } = props
  const units = useUnits()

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
          note: packNote(item, units, t),
        }))}
      />

      <button
        type="button"
        className="select"
        aria-pressed={selected}
        aria-label={t.select(suggestion.items.map((item) => item.name).join(', '))}
        onClick={onSelect}
      />

      {selected && onChoose && (
        <button type="button" className="button choose" disabled={busy} onClick={onChoose}>
          {t.chooseThisMeal}
        </button>
      )}
    </article>
  )
}
