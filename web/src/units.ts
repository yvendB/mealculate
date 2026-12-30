import { createContext, useContext } from 'react'
import { numberText, packsText } from './language.ts'
import type { Texts } from './texts/en.ts'

export const UNITS = ['metric', 'us'] as const
export type Units = (typeof UNITS)[number]

/** Everything is stored and calculated in metric units. This only decides what is
    shown and typed in. Carbs, protein and fat stay in grams, as on US labels. */
export const UnitsContext = createContext<Units>('metric')
export const useUnits = () => useContext(UnitsContext)

const GRAMS_PER_OUNCE = 28.3495
export const KG_PER_POUND = 0.45359237
export const CM_PER_INCH = 2.54

export const oneDecimal = (value: number) => Math.round(value * 10) / 10

export const foodUnit = (units: Units) => (units === 'us' ? 'oz' : 'g')

/** The number to show for some grams of food. Something never becomes 0 oz. */
export function fromGrams(grams: number, units: Units): number {
  if (units === 'metric' || grams === 0) return grams
  return Math.max(0.1, oneDecimal(grams / GRAMS_PER_OUNCE))
}

export function toGrams(amount: number, units: Units): number {
  return units === 'us' ? oneDecimal(amount * GRAMS_PER_OUNCE) : amount
}

/** With a space that never breaks the line. */
export function foodWeight(grams: number, units: Units, t: Texts): string {
  return `${numberText(fromGrams(grams, units), t)}\u00a0${foodUnit(units)}`
}

/** The solver writes amounts as text, like "1/2 tin (128 g)", and that is also how
    they are saved with what was eaten. */
export function amountText(amount: string, units: Units, t: Texts): string {
  return packsText(amount, t).replace(/(\d+(?:\.\d+)?) g\b/g, (_, grams) =>
    foodWeight(Number(grams), units, t),
  )
}
