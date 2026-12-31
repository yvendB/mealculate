import type { Budget, Item, Suggestion } from './api.ts'
import { isIncomplete } from './budget.ts'
import { Icon } from './Icon.tsx'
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
  /** Opens the selected meal to change its amounts. */
  onAdjust: () => void
  busy: boolean
}

export function SuggestionCard(props: Props) {
  const t = useTexts()
  const { suggestion, budget, selected, onSelect, onChoose, onAdjust, busy } = props
  const units = useUnits()

  return (
    <article
      className={selected ? 'card selected' : 'card'}
      data-key={suggestion.items.map((item) => item.product_id).join('+')}
    >
      <MealContent
        name={suggestion.name}
        eatenRecently={suggestion.eaten_recently}
        total={suggestion}
        incomplete={isIncomplete(suggestion.items)}
        budget={budget}
        items={suggestion.items.map((item) => ({
          ...item,
          amount: item.amount || `${Math.round(item.kcal)} kcal`,
          id: item.product_id,
          note: packNote(item, units, t),
        }))}
      />

      <button
        type="button"
        className="select"
        aria-pressed={selected}
        aria-label={t.select(suggestion.name ?? suggestion.items.map((item) => item.name).join(', '))}
        onClick={selected && onChoose ? onAdjust : onSelect}
      />

      {selected && onChoose && (
        <div className="choose-row">
          <button type="button" className="button choose" disabled={busy} onClick={onChoose}>
            {t.chooseThisMeal}
          </button>
          <button
            type="button"
            className="button choose"
            aria-label={t.changeMeal}
            onClick={onAdjust}
          >
            <Icon path="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
          </button>
        </div>
      )}
    </article>
  )
}
