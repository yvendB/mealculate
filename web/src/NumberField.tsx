interface Props {
  label: string
  name: string
  value?: number | null
  unit?: string
  min?: number
  max: number
  /** An optional field can stay empty and then shows "any". */
  optional?: boolean
}

/** The browser checks the limits when the form is submitted. */
export function NumberField({ label, name, value, unit, min = 0, max, optional }: Props) {
  return (
    <label className="input">
      {label}
      <span>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          required={!optional}
          placeholder={optional ? 'any' : undefined}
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
