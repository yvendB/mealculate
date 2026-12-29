import type { Budget, Meal } from './api.ts'

/** What is in the form right now. Text, because a field can be empty. */
export interface Fields {
  kcal: string
  carbs_g: string
  protein_g: string
  fat_g: string
  meal: Meal
}

export const EMPTY: Fields = {
  kcal: '',
  carbs_g: '',
  protein_g: '',
  fat_g: '',
  meal: 'dinner',
}

/** An empty field means "no target", which is not the same as a target of 0. */
function numberOrNull(text: string): number | null {
  return text === '' ? null : Number(text)
}

/** The budget to send, or null while the numbers are ones the API would reject. */
export function toBudget(fields: Fields): Budget | null {
  const budget = {
    kcal: Number(fields.kcal),
    carbs_g: numberOrNull(fields.carbs_g),
    protein_g: numberOrNull(fields.protein_g),
    fat_g: numberOrNull(fields.fat_g),
    meal: fields.meal,
  }
  const macros = [budget.carbs_g, budget.protein_g, budget.fat_g]
  const valid =
    budget.kcal > 0 &&
    budget.kcal <= 5000 &&
    macros.every((grams) => grams === null || (grams >= 0 && grams <= 1000))
  return valid ? budget : null
}
