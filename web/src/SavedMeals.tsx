import { useRef, useState } from 'react'
import { deleteSavedMeal, type SavedMeal, saveMeal } from './api.ts'
import { total } from './budget.ts'
import { apiText, useTexts } from './language.ts'
import { TrashButton } from './TrashButton.tsx'
import { foldAway } from './removed.ts'
import { useConfirming, useUnfold } from './useRemoving.ts'

interface Props {
  /** null until they are loaded. */
  meals: SavedMeal[] | null
  busy: boolean
  /** How many foods can still be added. */
  room: number
  onChoose: (meal: SavedMeal) => void
  onChange: (meals: SavedMeal[]) => void
}

/** The user's own meals: a tap chooses one, and they can be removed. */
export function SavedMeals({ meals, busy, room, onChoose, onChange }: Props) {
  const t = useTexts()
  const list = useRef<HTMLUListElement>(null)
  const [confirming, setConfirming] = useConfirming<number>()
  const [removed, setRemoved] = useState<SavedMeal | null>(null)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')
  useUnfold(
    list,
    meals?.map(({ id }) => id),
  )
  if (!meals) return null

  async function run(action: () => Promise<void>) {
    setRemoving(true)
    setError('')
    await action().catch((reason: Error) => setError(reason.message))
    setRemoving(false)
  }

  const remove = (meal: SavedMeal, row: HTMLElement) =>
    run(async () => {
      setConfirming(null)
      const fold = foldAway([row])
      try {
        await Promise.all([deleteSavedMeal(meal.id), fold?.finished])
        onChange(meals.filter((one) => one !== meal))
        setRemoved(meal)
      } finally {
        fold?.end()
      }
    })

  const undo = (meal: SavedMeal) =>
    run(async () => {
      const again = await saveMeal(meal)
      onChange([...meals, again].sort((a, b) => a.name.localeCompare(b.name)))
      setRemoved(null)
    })

  return (
    <section className="saved-meals" aria-label={t.saved}>
      {meals.length === 0 && !removed && <p className="hint">{t.noSavedMeals}</p>}
      <ul className="products" ref={list}>
        {meals.map((meal) => (
          <li key={meal.id}>
            <button
              type="button"
              className="product"
              disabled={busy || meal.foods.length > room}
              onClick={() => onChoose(meal)}
            >
              <span className="name">{meal.name}</span>{' '}
              <span>{Math.round(total(meal.foods).kcal)} kcal</span>
            </button>
            <TrashButton
              name={meal.name}
              confirming={confirming === meal.id}
              disabled={busy || removing}
              onAsk={() => setConfirming(meal.id)}
              onRemove={(row) => remove(meal, row)}
            />
          </li>
        ))}
      </ul>
      <p role="status">
        {apiText(error, t) ||
          (removed && (
            <>
              {t.removed(removed.name)}
              <button
                type="button"
                className="undo"
                disabled={removing}
                onClick={() => undo(removed)}
              >
                {t.undo}
              </button>
            </>
          ))}
      </p>
    </section>
  )
}
