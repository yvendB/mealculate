import { useState, type CSSProperties, type FormEvent } from 'react'
import type { Budget, Meal } from './api.ts'

const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack']

/** The ring around the calories is full at this many kcal. */
const RING_MAX_KCAL = 1500

const MACROS = [
  { name: 'carbs_g', label: 'Carbs' },
  { name: 'protein_g', label: 'Protein' },
  { name: 'fat_g', label: 'Fat' },
]

/** An empty field means "no target", which is not the same as a target of 0. */
function numberOrNull(value: FormDataEntryValue | null): number | null {
  return value ? Number(value) : null
}

interface Props {
  busy: boolean
  onSubmit: (budget: Budget) => void
}

export function BudgetForm({ busy, onSubmit }: Props) {
  // Only the ring needs to follow every keystroke. The other fields are read
  // once, when the form is submitted.
  const [kcal, setKcal] = useState('')
  const ringFill = Math.min(Number(kcal) / RING_MAX_KCAL, 1)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    onSubmit({
      kcal: Number(form.get('kcal')),
      carbs_g: numberOrNull(form.get('carbs_g')),
      protein_g: numberOrNull(form.get('protein_g')),
      fat_g: numberOrNull(form.get('fat_g')),
      meal: form.get('meal') as Meal,
    })
  }

  return (
    <form onSubmit={handleSubmit}>
      <label
        className="ring"
        style={{ '--fill': `${ringFill * 100}%` } as CSSProperties}
      >
        <span>Calories left</span>
        <input
          name="kcal"
          type="number"
          inputMode="numeric"
          min={1}
          max={5000}
          placeholder="0"
          required
          value={kcal}
          onChange={(event) => setKcal(event.target.value)}
        />
        <span>kcal</span>
      </label>

      <div className="macros">
        {MACROS.map(({ name, label }) => (
          <label className="macro" key={name}>
            <span>{label}</span>
            <span className="field">
              <input
                name={name}
                type="number"
                inputMode="numeric"
                min={0}
                max={1000}
                placeholder="any"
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
              value={meal}
              defaultChecked={meal === 'dinner'}
            />
            <span>{meal}</span>
          </label>
        ))}
      </fieldset>

      <button type="submit" disabled={busy}>
        {busy ? 'Looking…' : 'Show what fits'}
      </button>
    </form>
  )
}
