import { type Goal, MEALS } from './api.ts'
import type { Fields } from './budget.ts'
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
  goal: Goal | null
  /** False until it is known whether there is a goal. */
  loaded: boolean
  /** The user has set other numbers than what is left today. */
  changed: boolean
  /** Go back to what is left today. */
  onReset: () => void
  onEditGoal: () => void
  onAddFood: () => void
}

export function BudgetForm(props: Props) {
  const { fields, onChange, goal, loaded, changed, onReset, onEditGoal, onAddFood } = props

  return (
    <form className="budget" onSubmit={(event) => event.preventDefault()}>
      <div className="ring-row">
        <div className="side">
          {changed && (
            <button
              type="button"
              className="round"
              aria-label="Back to what is left today"
              onClick={onReset}
            >
              <Icon path="M4 4v5h5M4.6 9A8 8 0 1 1 4 13" />
            </button>
          )}
          <button type="button" className="goal" disabled={!loaded} onClick={onEditGoal}>
            <span>{goal ? 'Goal' : 'Set a'}</span>
            <strong>{goal ? Math.round(goal.kcal) : 'goal'}</strong>
          </button>
        </div>
        <CalorieRing
          label={changed ? 'For this meal' : 'Calories left'}
          full={goal?.kcal ?? FULL_TURN_KCAL}
          value={fields.kcal}
          onChange={(kcal) => onChange({ kcal })}
        />
        {goal && (
          <div className="side">
            <button type="button" className="round" aria-label="Add food" onClick={onAddFood}>
              <Icon path="M12 5v14M5 12h14" />
            </button>
          </div>
        )}
      </div>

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
