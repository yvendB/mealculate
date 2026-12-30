import { type Day, MEALS } from './api.ts'
import { type Fields, goalState, kcalLeft, total } from './budget.ts'
import { CalorieRing } from './CalorieRing.tsx'
import { Icon } from './Icon.tsx'
import { useTexts } from './language.ts'

const MACROS = [
  { name: 'carbs_g', label: 'carbs' },
  { name: 'protein_g', label: 'protein' },
  { name: 'fat_g', label: 'fat' },
] as const

// They leave room for the plus at the top right.
const FLAME =
  'M8.5 4c.3 3.5-4.5 6-4.5 11a7 7 0 0 0 14 0c0-2.5-1-4.5-2.5-6-.2 1.5-.8 2.5-1.8 3C13.5 8.5 12 5.5 8.5 4zM11 22c-1.8 0-3-1.3-3-3 0-1.8 1.5-2.5 2.5-4.5 1.8 1.2 3.5 2.7 3.5 4.5 0 1.7-1.2 3-3 3z'
const HOT_FOOD =
  'M2 13h18a9 9 0 0 1-5 8H7a9 9 0 0 1-5-8zM7 9c-1.5-1.5 1.5-2.5 0-4M12 9c-1.5-1.5 1.5-2.5 0-4'
const SMALL_PLUS = 'M20.5 1v6M17.5 4h6'

/** One full turn of the ring while there is no goal. */
const FULL_TURN_KCAL = 1500

interface Props {
  fields: Fields
  /** Gets only what has changed. */
  onChange: (change: Partial<Fields>) => void
  /** null until it has loaded. */
  day: Day | null
  /** The user has set other numbers than the recommended ones. */
  changed: boolean
  /** Go back to the recommended numbers. */
  onReset: () => void
  /** There is something left of the day's goal. */
  canMax: boolean
  /** The numbers are already everything that is left. */
  atMax: boolean
  /** Plan everything that is left for this meal. */
  onMax: () => void
  onEditGoal: () => void
  onAddFood: () => void
  onAddActivity: () => void
}

export function BudgetForm(props: Props) {
  const t = useTexts()
  const { fields, onChange, day, changed, onReset, canMax, atMax, onMax } = props
  const { onEditGoal, onAddFood, onAddActivity } = props
  const goal = day?.goal ?? null
  const left = kcalLeft(day) ?? 0
  const eaten = total(day?.entries ?? [])
  // Turning the ring still works then, to plan another meal anyway.
  const state = changed ? null : goalState(day)

  return (
    <form className="budget" onSubmit={(event) => event.preventDefault()}>
      <div className="ring-row">
        <div className="side">
          {changed && (
            <button
              type="button"
              className="round"
              aria-label={t.backToRecommended}
              onClick={onReset}
            >
              <Icon path="M4 4v5h5M4.6 9A8 8 0 1 1 4 13" />
            </button>
          )}
          {canMax && (
            <button
              type="button"
              className="round max"
              aria-label={t.maxLeft}
              disabled={atMax}
              onClick={onMax}
            >
              Max
            </button>
          )}
        </div>
        <CalorieRing
          className={state ?? ''}
          label={goal ? t.forMeal(fields.meal) : t.caloriesLeft}
          unit={goal ? t.ofKcalLeft(Math.max(left, 0)) : 'kcal'}
          full={goal?.kcal ?? FULL_TURN_KCAL}
          left={Math.max(left, 0)}
          value={fields.kcal}
          onChange={(kcal) => onChange({ kcal })}
          result={
            state && (
              <div className="result">
                {state === 'over' ? (
                  <>
                    <strong>{-left}</strong>
                    <span>{t.kcalOver}</span>
                  </>
                ) : (
                  <>
                    <Icon path="M5 12.5l4.5 4.5L19 7.5" />
                    <span>{t.goalReached}</span>
                  </>
                )}
                <span className="of-goal">
                  {Math.round(eaten.kcal)} / {Math.round(goal!.kcal)} kcal
                </span>
              </div>
            )
          }
        />
        {goal && (
          <div className="side">
            <button
              type="button"
              className="round"
              aria-label={t.addActivity}
              onClick={onAddActivity}
            >
              <Icon path={FLAME + SMALL_PLUS} />
            </button>
            <button type="button" className="round" aria-label={t.addFood} onClick={onAddFood}>
              <Icon path={HOT_FOOD + SMALL_PLUS} />
            </button>
          </div>
        )}
      </div>

      {day && !goal && (
        <button type="button" className="button strong" onClick={onEditGoal}>
          {t.setGoal}
        </button>
      )}

      <div className="macros">
        {MACROS.map(({ name, label }) => {
          const grams = Math.round(eaten[name])
          const target = goal?.[name]
          return (
            <div className="macro" key={name}>
              {state ? (
                // Nothing left to plan, so only what was eaten counts.
                <span>{t[label]}</span>
              ) : (
                <label>
                  <span>{t[label]}</span>
                  <span className="field">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={1000}
                      placeholder={t.any}
                      value={fields[name]}
                      onChange={(event) => onChange({ [name]: event.target.value })}
                    />
                    <span className="unit">g</span>
                  </span>
                </label>
              )}
              {(state || target) && (
                <span className={state ? 'of-goal done' : 'of-goal'}>
                  {target ? `${grams} / ${Math.round(target)} g` : `${grams} g`}
                </span>
              )}
              {target ? <progress aria-hidden="true" max={target} value={eaten[name]} /> : null}
            </div>
          )
        })}
      </div>

      <fieldset>
        <legend>{t.meal}</legend>
        {MEALS.map((meal) => (
          <label key={meal}>
            <input
              type="radio"
              name="meal"
              checked={fields.meal === meal}
              onChange={() => onChange({ meal })}
            />
            <span>{t.mealsShort[meal]}</span>
          </label>
        ))}
      </fieldset>
    </form>
  )
}
