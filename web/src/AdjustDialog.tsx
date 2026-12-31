import { useEffect, useRef, useState } from 'react'
import type { Budget, Item, Suggestion } from './api.ts'
import { isIncomplete, total } from './budget.ts'
import { Icon } from './Icon.tsx'
import { apiText, useTexts } from './language.ts'
import { MealContent } from './MealContent.tsx'
import { openDialog } from './openDialog.ts'
import { withGrams } from './portions.ts'
import { amountText, useUnits } from './units.ts'

/** As much as can be typed in when adding food. */
const MAX_GRAMS = 2000

interface Props {
  suggestion: Suggestion
  budget: Budget
  error: string
  busy: boolean
  /** Tracks what is left of the suggestion. Gets the card, too, to animate it. */
  onChoose: (items: Item[], card: HTMLElement) => void
  onClose: () => void
}

/** A suggestion whose amounts can be changed before it is tracked. */
export function AdjustDialog({ suggestion, budget, error, busy, onChoose, onClose }: Props) {
  const t = useTexts()
  const units = useUnits()
  const dialog = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLElement>(null)
  useEffect(() => openDialog(dialog.current!), [])

  // All foods stay in here, so that one that was removed can come back.
  const [foods, setFoods] = useState(suggestion.items)
  const [removed, setRemoved] = useState<string[]>([])
  const items = foods.filter((item) => !removed.includes(item.product_id))
  const lastRemoved = foods.find((item) => item.product_id === removed.at(-1))

  function change(item: Item, grams: number) {
    // From the original, so that rounding errors do not add up.
    const original = suggestion.items.find((one) => one.product_id === item.product_id)!
    setFoods(foods.map((one) => (one === item ? withGrams(original, grams) : one)))
  }

  return (
    <dialog ref={dialog} className="meal" aria-label={t.changeMeal} onClose={onClose}>
      <h2>{t.meals[budget.meal]}</h2>
      <article className="card selected adjust" ref={card}>
        <MealContent
          name={suggestion.name}
          total={total(items)}
          incomplete={isIncomplete(items)}
          budget={budget}
          items={items.map((item) => ({
            id: item.product_id,
            name: item.name,
            amount: item.amount || `${Math.round(item.kcal)} kcal`,
            kcal: item.kcal,
            control: item.grams !== null && item.step_g !== null && (
              <div className="stepper">
                <button
                  type="button"
                  aria-label={t.less(item.name)}
                  disabled={item.grams - item.step_g <= 0}
                  onClick={() => change(item, item.grams! - item.step_g!)}
                >
                  <Icon path="M6 12h12" />
                </button>
                <output>{amountText(item.amount, units, t)}</output>
                <button
                  type="button"
                  aria-label={t.more(item.name)}
                  disabled={item.grams + item.step_g > MAX_GRAMS}
                  onClick={() => change(item, item.grams! + item.step_g!)}
                >
                  <Icon path="M6 12h12M12 6v12" />
                </button>
              </div>
            ),
            action: (
              <button
                type="button"
                className="remove"
                aria-label={t.remove(item.name)}
                onClick={() => setRemoved([...removed, item.product_id])}
              >
                <Icon path="M7 7l10 10M17 7L7 17" />
              </button>
            ),
          }))}
        />
      </article>
      <div className="actions">
        <p role="status">
          {apiText(error, t) ||
            (lastRemoved && (
              <>
                {t.removed(lastRemoved.name)}
                <button
                  type="button"
                  className="undo"
                  onClick={() => setRemoved(removed.slice(0, -1))}
                >
                  {t.undo}
                </button>
              </>
            ))}
        </p>
        <button type="button" className="button" onClick={() => dialog.current!.close()}>
          {t.cancel}
        </button>
        <button
          type="button"
          className="button strong"
          disabled={busy || items.length === 0}
          onClick={() => onChoose(items, card.current!)}
        >
          {t.chooseThisMeal}
        </button>
      </div>
    </dialog>
  )
}
