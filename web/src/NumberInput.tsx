import { type ChangeEvent, type ComponentProps, useRef } from 'react'

type Props = Omit<ComponentProps<'input'>, 'type' | 'max' | 'onFocus' | 'onClick'> & { max: number }

/** A number that is replaced by typing right after a tap, and never gets larger
    than its maximum. */
export function NumberInput({ max, inputMode = 'decimal', onChange, ...rest }: Props) {
  /** Has the focus, but was not clicked or changed since then. */
  const fresh = useRef(false)

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    fresh.current = false
    if (Number(event.target.value) > max) event.target.value = String(max)
    onChange?.(event)
  }

  return (
    <input
      {...rest}
      type="number"
      inputMode={inputMode}
      // Otherwise only whole numbers are allowed.
      step={inputMode === 'decimal' ? 'any' : undefined}
      max={max}
      onChange={handleChange}
      onFocus={(event) => {
        fresh.current = true
        event.target.select()
      }}
      // The tap that gives the focus also places the cursor, which would undo the
      // selection. The next tap may do that.
      onClick={(event) => {
        if (fresh.current) event.currentTarget.select()
        fresh.current = false
      }}
    />
  )
}
