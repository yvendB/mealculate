import type { Budget, Day, EntryInput, Meal, Nutrition, Suggestion } from './api.ts'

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

const MACROS = ['carbs_g', 'protein_g', 'fat_g'] as const

/** Calories eaten so far. */
export function eatenKcal(day: Day): number {
  return Math.round(day.entries.reduce((sum, entry) => sum + entry.kcal, 0))
}

/** What the goal still allows today, as form fields. Empty without a goal. */
export function whatIsLeft(day: Day | null): Partial<Fields> {
  if (!day?.goal) return {}
  const { goal, entries } = day

  const kcal = Math.round(goal.kcal) - eatenKcal(day)
  const left: Partial<Fields> = { kcal: kcal > 0 ? String(kcal) : '' }
  for (const macro of MACROS) {
    const target = goal[macro]
    if (target === null) continue
    const eaten = entries.reduce((sum, entry) => sum + (entry[macro] ?? 0), 0)
    left[macro] = String(Math.max(0, Math.round(target - eaten)))
  }
  return left
}

/** A whole suggestion becomes one entry, so one tap can also remove it again. */
export function suggestionAsEntry(suggestion: Suggestion): EntryInput {
  const { kcal, carbs_g, protein_g, fat_g, items } = suggestion
  const name = items.map((item) => `${item.amount} ${item.name}`).join(' + ')
  return { name, kcal, carbs_g, protein_g, fat_g }
}

export function gramsAsEntry(name: string, per100g: Nutrition, grams: number): EntryInput {
  return {
    name: `${grams} g ${name}`,
    kcal: (per100g.kcal * grams) / 100,
    carbs_g: (per100g.carbs_g * grams) / 100,
    protein_g: (per100g.protein_g * grams) / 100,
    fat_g: (per100g.fat_g * grams) / 100,
  }
}
