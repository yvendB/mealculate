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
}

export function BudgetForm(props: Props) {
  const t = useTexts()
  const { fields, onChange, day, changed, onReset, canMax, atMax, onMax, onEditGoal, onAddFood } =
    props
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
            <button type="button" className="round" aria-label={t.addFood} onClick={onAddFood}>
              <Icon path="M12 5v14M5 12h14" />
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
