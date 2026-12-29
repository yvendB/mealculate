import type { ReactNode } from 'react'

interface Props<T extends string> {
  name: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  className: string
  children: (option: T) => ReactNode
}

/** Exactly one of a few options, side by side. */
export function Choice<T extends string>(props: Props<T>) {
  const { name, options, value, onChange, className, children } = props
  return (
    <fieldset className={className}>
      <legend>{name}</legend>
      {options.map((option) => (
        <label key={option}>
          <input
            type="radio"
            name={name}
            checked={value === option}
            onChange={() => onChange(option)}
          />
          {children(option)}
        </label>
      ))}
    </fieldset>
  )
}
