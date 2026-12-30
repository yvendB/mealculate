import { useState } from 'react'
import type { SavedBody } from './api.ts'
import {
  ACTIVITIES,
  type Body,
  type DailyLife,
  dailyCalories,
  type Direction,
  warning,
} from './calories.ts'
import { Icon } from './Icon.tsx'
import { useTexts } from './language.ts'
import { CM_PER_INCH, KG_PER_POUND, oneDecimal, type Units, useUnits } from './units.ts'

const DAILY_LIVES = Object.keys(ACTIVITIES) as DailyLife[]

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
  activity: 'walking' as DailyLife,
  direction: 'keep' as Direction,
  perWeek: '0',
}

/** What was typed in the last time. */
function toFields(body: SavedBody, units: Units): typeof EMPTY {
  const us = units === 'us'
  const kgPerUnit = us ? KG_PER_POUND : 1
  const height = oneDecimal((body.height_cm ?? 0) / (us ? CM_PER_INCH : 1))
  const feet = Math.floor(height / 12)
  return {
    weight: String(oneDecimal(body.weight_kg / kgPerUnit)),
    height: height === 0 ? '' : String(us ? feet : height),
    inches: height === 0 ? '' : String(oneDecimal(height - feet * 12)),
    age: String(body.age ?? ''),
    sex: body.sex ?? '',
    activity: body.activity ?? EMPTY.activity,
    direction: body.direction ?? EMPTY.direction,
    perWeek: String(Math.round(((body.kg_per_week ?? 0) / kgPerUnit) * 100) / 100),
  }
}

/** null until all of them are possible values. */
function toBody(fields: typeof EMPTY, units: Units): Body | null {
  const kgPerUnit = units === 'us' ? KG_PER_POUND : 1
  const weightKg = Number(fields.weight) * kgPerUnit
  const heightCm =
    units === 'us'
      ? (Number(fields.height) * 12 + Number(fields.inches)) * CM_PER_INCH
      : Number(fields.height)
  const age = fields.age === '' ? null : Number(fields.age)
  const kgPerWeek = Number(fields.perWeek) * kgPerUnit
  // The same limits as in the API.
  if (weightKg < 30 || weightKg > 300 || heightCm < 120 || heightCm > 230) return null
  if ((age !== null && (age < 1 || age > 120)) || kgPerWeek < 0 || kgPerWeek > 5) return null
  return {
    weight_kg: weightKg,
    height_cm: heightCm,
    age,
    sex: fields.sex === '' ? null : (fields.sex as 'female' | 'male'),
    activity: fields.activity,
    direction: fields.direction,
    kg_per_week: kgPerWeek,
  }
}

interface Props {
  /** null if nothing was typed in before. */
  saved: SavedBody | null
  /** Called with every change that gives a result. */
  onResult: (kcal: number, warning: string, body: Body) => void
}

/** Works out the calories per day. */
export function GoalCalculator({ saved, onResult }: Props) {
  const t = useTexts()
  const units = useUnits()
  const [fields, setFields] = useState(() => (saved ? toFields(saved, units) : EMPTY))

  /** Whether the examples for the daily life are shown. */
  const [explained, setExplained] = useState(false)

  function change(part: Partial<typeof EMPTY>) {
    const next = { ...fields, ...part }
    setFields(next)
    const body = toBody(next, units)
    if (body) onResult(dailyCalories(body), warning(body, units, t), body)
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
      <div className="with-info">
        <label className="input">
          {t.activity}
          <span>
            <select
              value={fields.activity}
              onChange={(event) => change({ activity: event.target.value as DailyLife })}
            >
              {DAILY_LIVES.map((name) => (
                <option key={name} value={name}>
                  {t.activities[name]}
                </option>
              ))}
            </select>
          </span>
        </label>
        <button
          type="button"
          className="button info"
          aria-label={t.examples}
          aria-expanded={explained}
          onClick={() => setExplained(!explained)}
        >
          <Icon path="M12 11v6M12 7v.01M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0z" />
        </button>
      </div>
      {explained && (
        <ul className="examples" aria-label={t.examples}>
          {DAILY_LIVES.map((name) => (
            <li key={name}>
              <strong>{t.activities[name]}</strong> {t.activityExamples[name]}
            </li>
          ))}
        </ul>
      )}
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
