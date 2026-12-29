import { type Goal, MEALS } from './api.ts'
import type { Fields } from './budget.ts'
import { CalorieRing } from './CalorieRing.tsx'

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
  onEditGoal: () => void
  onAddFood: () => void
}

export function BudgetForm(props: Props) {
  const { fields, onChange, goal, loaded, changed, onEditGoal, onAddFood } = props

  return (
    <form className="budget" onSubmit={(event) => event.preventDefault()}>
      <div className="ring-row">
        <button type="button" className="side" disabled={!loaded} onClick={onEditGoal}>
          <span>{goal ? 'Goal' : 'Set a'}</span>
          <strong>{goal ? Math.round(goal.kcal) : 'goal'}</strong>
        </button>
        <CalorieRing
          label={changed ? 'For this meal' : 'Calories left'}
          full={goal?.kcal ?? FULL_TURN_KCAL}
          value={fields.kcal}
          onChange={(kcal) => onChange({ kcal })}
        />
        {goal && (
          <button type="button" className="side" onClick={onAddFood}>
            <span>Add</span>
            <strong>food</strong>
          </button>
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
