import type { Texts } from './texts/en.ts'

/** Shares of the calories in percent, in the order carbs, protein, fat. */
export const SPLITS = [
  { name: 'balanced', percent: [50, 25, 25] },
  { name: 'protein', percent: [40, 35, 25] },
  { name: 'lowCarb', percent: [20, 40, 40] },
] as const

/** 1 g of carbs or protein has about 4 kcal, 1 g of fat about 9. */
const KCAL_PER_GRAM = [4, 4, 9]

// null is a macro without a goal.
type Macros = (number | null)[]

export function toGrams(percent: Macros, kcal: number): Macros {
  return percent.map((share, i) =>
    share === null ? null : Math.round((kcal * share) / 100 / KCAL_PER_GRAM[i]),
  )
}

/** Only the grams are saved, so this works out the shares they came from. */
export function toPercent(grams: Macros, kcal: number): Macros {
  return grams.map((amount, i) =>
    amount === null ? null : Math.round((amount * KCAL_PER_GRAM[i] * 100) / kcal),
  )
}

/** Why these shares cannot be used, or ''. */
export function splitProblem(percent: Macros, t: Texts): string {
  const sum = percent.reduce<number>((all, share) => all + (share ?? 0), 0)
  // With a macro left open there may be something left for it.
  const fits = percent.includes(null) ? sum <= 100 : sum === 100
  return fits ? '' : t.splitProblem(sum)
}
