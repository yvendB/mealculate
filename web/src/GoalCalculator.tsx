import { useState } from 'react'
import { ACTIVITIES, type Body, dailyCalories, type Direction, warning } from './calories.ts'
import { useTexts } from './language.ts'
import { CM_PER_INCH, KG_PER_POUND, type Units, useUnits } from './units.ts'

/** With a usual change per week, in kg or in pounds. */
const DIRECTIONS: { value: Direction; perWeek: Record<Units, string> }[] = [
  { value: 'lose', perWeek: { metric: '0.5', us: '1' } },
  { value: 'keep', perWeek: { metric: '0', us: '0' } },
  { value: 'gain', perWeek: { metric: '0.2', us: '0.5' } },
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
  const t = useTexts()
  const units = useUnits()
  const [fields, setFields] = useState(EMPTY)

  function change(part: Partial<typeof EMPTY>) {
    const next = { ...fields, ...part }
    setFields(next)
    const body = toBody(next, units)
    if (body) onResult(dailyCalories(body), warning(body, units, t))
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
    <div className="group" role="group" aria-label={t.calculator}>
      <div className="columns two">
        {number('weight', t.weight, bodyUnit)}
        {units === 'us' ? (
          <div className="columns two">
            {number('height', t.height, 'ft')}
            {number('inches', t.inches, 'in')}
          </div>
        ) : (
          number('height', t.height, 'cm')
        )}
        {number('age', t.age, '', t.optional)}
        <label className="input">
          {t.sex}
          <span>
            <select value={fields.sex} onChange={(event) => change({ sex: event.target.value })}>
              <option value="">{t.optional}</option>
              <option value="female">{t.female}</option>
              <option value="male">{t.male}</option>
            </select>
          </span>
        </label>
      </div>
      <label className="input">
        {t.activity}
        <span>
          <select
            value={fields.activity}
            onChange={(event) => change({ activity: event.target.value })}
          >
            {ACTIVITIES.map(({ factor, name }) => (
              <option key={factor} value={factor}>
                {t.activities[name]}
              </option>
            ))}
          </select>
        </span>
      </label>
      <fieldset className="three">
        <legend>{t.weightGoal}</legend>
        {DIRECTIONS.map(({ value, perWeek }) => (
          <label key={value}>
            <input
              type="radio"
              name="direction"
              checked={fields.direction === value}
              onChange={() => change({ direction: value, perWeek: perWeek[units] })}
            />
            <span>{t.directions[value]}</span>
          </label>
        ))}
      </fieldset>
      {fields.direction !== 'keep' && number('perWeek', t.perWeek, bodyUnit)}
    </div>
  )
}
