import { useState } from 'react'
import { ACTIVITIES, type Body, dailyCalories, type Direction, warning } from './calories.ts'

const DIRECTIONS: { value: Direction; label: string; kgPerWeek: string }[] = [
  { value: 'lose', label: 'Lose', kgPerWeek: '0.5' },
  { value: 'keep', label: 'Keep', kgPerWeek: '0' },
  { value: 'gain', label: 'Gain', kgPerWeek: '0.2' },
]

const EMPTY = {
  weight: '',
  height: '',
  age: '',
  sex: '',
  activity: String(ACTIVITIES[1].factor),
  direction: 'keep' as Direction,
  kgPerWeek: '0',
}

/** null until weight and height are possible values. */
function toBody(fields: typeof EMPTY): Body | null {
  const weightKg = Number(fields.weight)
  const heightCm = Number(fields.height)
  if (weightKg < 30 || weightKg > 300 || heightCm < 120 || heightCm > 230) return null
  return {
    weightKg,
    heightCm,
    age: fields.age === '' ? null : Number(fields.age),
    sex: fields.sex === '' ? null : (fields.sex as 'female' | 'male'),
    activity: Number(fields.activity),
    direction: fields.direction,
    kgPerWeek: Number(fields.kgPerWeek),
  }
}

interface Props {
  /** Called with every change that gives a result. */
  onResult: (kcal: number, warning: string) => void
}

/** Works out the calories per day. What is typed in here is not saved anywhere. */
export function GoalCalculator({ onResult }: Props) {
  const [fields, setFields] = useState(EMPTY)

  function change(part: Partial<typeof EMPTY>) {
    const next = { ...fields, ...part }
    setFields(next)
    const body = toBody(next)
    if (body) onResult(dailyCalories(body), warning(body))
  }

  const number = (
    name: 'weight' | 'height' | 'age' | 'kgPerWeek',
    label: string,
    unit: string,
    placeholder?: string,
  ) => (
    <label className="input">
      {label}
      <span>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          min={0}
          placeholder={placeholder}
          value={fields[name]}
          onChange={(event) => change({ [name]: event.target.value })}
        />
        {unit}
      </span>
    </label>
  )

  return (
    <div className="group" role="group" aria-label="Calculator">
      <div className="columns two">
        {number('weight', 'Weight', 'kg')}
        {number('height', 'Height', 'cm')}
        {number('age', 'Age', '', 'optional')}
        <label className="input">
          Sex
          <span>
            <select value={fields.sex} onChange={(event) => change({ sex: event.target.value })}>
              <option value="">optional</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </span>
        </label>
      </div>
      <label className="input">
        Activity
        <span>
          <select
            value={fields.activity}
            onChange={(event) => change({ activity: event.target.value })}
          >
            {ACTIVITIES.map(({ factor, label }) => (
              <option key={factor} value={factor}>
                {label}
              </option>
            ))}
          </select>
        </span>
      </label>
      <fieldset className="three">
        <legend>Weight goal</legend>
        {DIRECTIONS.map(({ value, label, kgPerWeek }) => (
          <label key={value}>
            <input
              type="radio"
              name="direction"
              checked={fields.direction === value}
              onChange={() => change({ direction: value, kgPerWeek })}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      {fields.direction !== 'keep' && number('kgPerWeek', 'Per week', 'kg')}
    </div>
  )
}
