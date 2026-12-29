import { useRemembered } from './useRemembered.ts'

export const THEMES = ['dark', 'light'] as const

/** The colours of each one are in designs.css. */
export const DESIGNS = ['basic', 'latte', 'aqua', 'sage', 'lavender'] as const

/** Has to be used on every page, because it also applies the colours. */
export function useLook() {
  const [theme, setTheme] = useRemembered('theme', THEMES)
  const [design, setDesign] = useRemembered('design', DESIGNS)
  return { theme, setTheme, design, setDesign }
}

export type Look = ReturnType<typeof useLook>
