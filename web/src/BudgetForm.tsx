import { type Day, MEALS } from './api.ts'
import { type Fields, goalState, gramsLeft, kcalLeft } from './budget.ts'
import { CalorieRing } from './CalorieRing.tsx'
import { Icon } from './Icon.tsx'

const MACROS = [
  { name: 'carbs_g', label: 'Carbs' },
  { name: 'protein_g', label: 'Protein' },
  { name: 'fat_g', label: 'Fat' },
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
  onEditGoal: () => void
  onAddFood: () => void
}

export function BudgetForm(props: Props) {
  const { fields, onChange, day, changed, onReset, onEditGoal, onAddFood } = props
  const goal = day?.goal ?? null
  const left = kcalLeft(day) ?? 0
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
              aria-label="Back to the recommended amount"
              onClick={onReset}
            >
              <Icon path="M4 4v5h5M4.6 9A8 8 0 1 1 4 13" />
            </button>
          )}
          {goal && (
            <button type="button" className="goal" onClick={onEditGoal}>
              <span>Goal</span>
              <strong>{Math.round(goal.kcal)}</strong>
            </button>
          )}
        </div>
        <CalorieRing
          className={state ?? ''}
          label={goal ? `For ${fields.meal}` : 'Calories left'}
          unit={goal ? `of ${Math.max(left, 0)} kcal left` : 'kcal'}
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
                    <span>kcal over</span>
                  </>
                ) : (
                  <>
                    <Icon path="M5 12.5l4.5 4.5L19 7.5" />
                    <span>Goal reached</span>
                  </>
                )}
              </div>
            )
          }
        />
        {goal && (
          <div className="side">
            <button type="button" className="round" aria-label="Add food" onClick={onAddFood}>
              <Icon path="M12 5v14M5 12h14" />
            </button>
          </div>
        )}
      </div>

      {day && !goal && (
        <button type="button" className="button strong" onClick={onEditGoal}>
          Set a goal
        </button>
      )}

      <div className="macros">
        {MACROS.map(({ name, label }) => (
          <label className="macro" key={name}>
            <span>{label}</span>
            <span className="field">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={1000}
                placeholder="any"
                value={fields[name]}
                onChange={(event) => onChange({ [name]: event.target.value })}
              />
              <span className="unit">g</span>
            </span>
            {/* How much of the day is left. */}
            {goal?.[name] ? (
              <progress aria-hidden="true" max={goal[name]} value={gramsLeft(day, name)!} />
            ) : null}
          </label>
        ))}
      </div>

      <fieldset>
        <legend>Meal</legend>
        {MEALS.map((meal) => (
          <label key={meal}>
            <input
              type="radio"
              name="meal"
              checked={fields.meal === meal}
              onChange={() => onChange({ meal })}
            />
            <span>{meal}</span>
          </label>
        ))}
      </fieldset>
    </form>
  )
}
