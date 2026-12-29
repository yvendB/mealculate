import { createContext, useContext } from 'react'
import { de } from './texts/de.ts'
import { en, type Texts } from './texts/en.ts'
import { es } from './texts/es.ts'
import { fr } from './texts/fr.ts'

/** To add a language, translate texts/en.ts into a new file and list it here. */
export const TEXTS = { en, de, fr, es }
export type Language = keyof typeof TEXTS
/** The first one is the default. */
export const LANGUAGES = Object.keys(TEXTS) as Language[]

export const TextsContext = createContext<Texts>(en)
/** All texts in the language of the user. */
export const useTexts = () => useContext(TextsContext)

/** Translates a message from the API. The numbers in it can be different every
    time, so it is looked up without them and they are put back in afterwards. */
export function apiText(message: string, t: Texts): string {
  const numbers = message.match(/\d+/g) ?? []
  const translated = t.api[message.replace(/\d+/g, '#')]
  if (!translated) return message
  let next = 0
  return translated.replace(/#/g, () => numbers[next++])
}

/** 3.5 is "3,5" in German. */
export const numberText = (value: number | string, t: Texts) => String(value).replace('.', t.decimalPoint)

/** The name of one pack. Names nobody has translated stay as they are. */
export const packUnit = (unit: string, t: Texts) => t.packUnits[unit.toLowerCase()]?.[0] ?? unit

/** Translates the packs in an amount from the solver, like "1 1/2 tins (190 g)".
    It adds an s to every unit when there is more than one. */
export function packsText(amount: string, t: Texts): string {
  return amount.replace(/^([\d/. ]+) (.+)(?= \()/, (_, count: string, unit: string) => {
    const several = !/^(1|\d\/\d|0\.\d+)$/.test(count)
    const names = t.packUnits[(several ? unit.slice(0, -1) : unit).toLowerCase()]
    return `${numberText(count, t)} ${names ? names[several ? 1 : 0] : unit}`
  })
}
