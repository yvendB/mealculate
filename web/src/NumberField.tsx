import { NumberInput } from './NumberInput.tsx'

interface Props {
  label: string
  name: string
  value?: number | null
  unit?: string
  min?: number
  max: number
}

/** The browser checks the limits when the form is submitted. */
export function NumberField({ label, name, value, unit, min = 0, max }: Props) {
  return (
    <label className="input">
      {label}
      <span>
        <NumberInput
          required
          name={name}
          min={min}
          max={max}
          defaultValue={value ?? ''}
        />
        {unit}
      </span>
    </label>
  )
}
