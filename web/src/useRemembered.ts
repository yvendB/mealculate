import { useLayoutEffect, useState } from 'react'

/** A setting. It is remembered on this device and set as a data attribute on
    <html>, which is where the CSS reads the look. The first option is
    the default. */
export function useRemembered<T extends string>(name: string, options: readonly T[]) {
  const [value, setValue] = useState<T>(
    () => options.find((option) => option === localStorage.getItem(name)) ?? options[0],
  )

  useLayoutEffect(() => {
    document.documentElement.dataset[name] = value
    localStorage.setItem(name, value)
  }, [name, value])

  return [value, setValue] as const
}
