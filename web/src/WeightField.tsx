import { useState } from 'react'
import { useTexts } from './language.ts'
import { foodUnit, fromGrams, toGrams, useUnits } from './units.ts'

interface Props {
  label: string
  /** The form gets the grams under this name. */
  name: string
  /** All of these are in grams. */
  value?: number | null
  min?: number
  max: number
  /** Can stay empty. The form then gets 0. */
  optional?: boolean
}

/** A weight of food, typed in as grams or ounces. */
export function WeightField({ label, name, value, min = 0, max, optional = false }: Props) {
  const t = useTexts()
  const units = useUnits()
  // Ounces are rounded, so a value nobody has changed keeps its exact grams.
  const [grams, setGrams] = useState(value ?? null)

  return (
    <label className="input">
      {label}
      <span>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          required={!optional}
          placeholder={optional ? t.optional : undefined}
          min={fromGrams(min, units)}
          max={fromGrams(max, units)}
          defaultValue={value == null ? '' : fromGrams(value, units)}
          onChange={(event) =>
            setGrams(Math.min(toGrams(Number(event.target.value), units), max))
          }
        />
        <input type="hidden" name={name} value={grams ?? ''} />
        {foodUnit(units)}
      </span>
    </label>
  )
}
