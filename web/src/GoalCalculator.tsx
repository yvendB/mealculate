import { useState } from 'react'
import { ACTIVITIES, type Body, dailyCalories, type Direction, warning } from './calories.ts'
import { CM_PER_INCH, KG_PER_POUND, type Units, useUnits } from './units.ts'

/** With a usual change per week, in kg or in pounds. */
const DIRECTIONS: { value: Direction; label: string; perWeek: Record<Units, string> }[] = [
  { value: 'lose', label: 'Lose', perWeek: { metric: '0.5', us: '1' } },
  { value: 'keep', label: 'Keep', perWeek: { metric: '0', us: '0' } },
  { value: 'gain', label: 'Gain', perWeek: { metric: '0.2', us: '0.5' } },
]

/** As typed in: kg and cm, or pounds, feet and inches. */
const EMPTY = {
  weight: '',
  height: '',
  inches: '',
  age: '',
  sex: '',
  activity: String(ACTIVITIES[1].factor),
  direction: 'keep' as Direction,
  perWeek: '0',
}

/** null until weight and height are possible values. */
function toBody(fields: typeof EMPTY, units: Units): Body | null {
  const kgPerUnit = units === 'us' ? KG_PER_POUND : 1
  const weightKg = Number(fields.weight) * kgPerUnit
  const heightCm =
    units === 'us'
      ? (Number(fields.height) * 12 + Number(fields.inches)) * CM_PER_INCH
      : Number(fields.height)
  if (weightKg < 30 || weightKg > 300 || heightCm < 120 || heightCm > 230) return null
  return {
    weightKg,
    heightCm,
    age: fields.age === '' ? null : Number(fields.age),
    sex: fields.sex === '' ? null : (fields.sex as 'female' | 'male'),
    activity: Number(fields.activity),
    direction: fields.direction,
    kgPerWeek: Number(fields.perWeek) * kgPerUnit,
  }
}

interface Props {
  /** Called with every change that gives a result. */
  onResult: (kcal: number, warning: string) => void
}

/** Works out the calories per day. What is typed in here is not saved anywhere. */
export function GoalCalculator({ onResult }: Props) {
  const units = useUnits()
  const [fields, setFields] = useState(EMPTY)

  function change(part: Partial<typeof EMPTY>) {
    const next = { ...fields, ...part }
    setFields(next)
    const body = toBody(next, units)
    if (body) onResult(dailyCalories(body), warning(body, units))
  }

  const bodyUnit = units === 'us' ? 'lb' : 'kg'
  const number = (
    name: 'weight' | 'height' | 'inches' | 'age' | 'perWeek',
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
        {number('weight', 'Weight', bodyUnit)}
        {units === 'us' ? (
          <div className="columns two">
            {number('height', 'Height', 'ft')}
            {number('inches', 'Inches', 'in')}
          </div>
        ) : (
          number('height', 'Height', 'cm')
        )}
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
        {DIRECTIONS.map(({ value, label, perWeek }) => (
          <label key={value}>
            <input
              type="radio"
              name="direction"
              checked={fields.direction === value}
              onChange={() => change({ direction: value, perWeek: perWeek[units] })}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      {fields.direction !== 'keep' && number('perWeek', 'Per week', bodyUnit)}
    </div>
  )
}
