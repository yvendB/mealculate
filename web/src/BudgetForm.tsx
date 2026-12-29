import type { Meal } from './api.ts'
import type { Fields } from './budget.ts'
import { CalorieRing } from './CalorieRing.tsx'

const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack']

const MACROS = [
  { name: 'carbs_g', label: 'Carbs' },
  { name: 'protein_g', label: 'Protein' },
  { name: 'fat_g', label: 'Fat' },
] as const

interface Props {
  fields: Fields
  onChange: (fields: Fields) => void
}

export function BudgetForm({ fields, onChange }: Props) {
  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <CalorieRing
        value={fields.kcal}
        onChange={(kcal) => onChange({ ...fields, kcal })}
      />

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
                onChange={(event) =>
                  onChange({ ...fields, [name]: event.target.value })
                }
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
              onChange={() => onChange({ ...fields, meal })}
            />
            <span>{meal}</span>
          </label>
        ))}
      </fieldset>
    </form>
  )
}
