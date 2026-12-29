import { type Budget, type Day, type Food, type Goal, type Meal, MEALS, type Nutrition } from './api.ts'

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
export type Macro = (typeof MACROS)[number]

/** How the calories of a day are usually spread, in percent. */
const SHARES: Record<Meal, number> = { breakfast: 25, lunch: 35, dinner: 30, snack: 10 }

/** This close to the goal counts as reached. No meal fits into so little. */
const CLOSE_KCAL = 50

/** The meals still to come today: not eaten yet, and not over by the time of day. */
function mealsToCome(day: Day | null): Meal[] {
  const hour = new Date().getHours()
  const first = hour < 11 ? 0 : hour < 15 ? 1 : 2
  return MEALS.slice(first).filter((meal) => !day?.entries.some((entry) => entry.meal === meal))
}

export function nextMeal(day: Day | null): Meal {
  return mealsToCome(day)[0] ?? 'snack'
}

/** Which part of what is left today should go to this meal, 0 to 1. The rest is
    for the other meals still to come. */
function shareOf(meal: Meal, day: Day): number {
  const others = mealsToCome(day).filter((other) => other !== meal)
  return SHARES[meal] / others.reduce((sum, other) => sum + SHARES[other], SHARES[meal])
}

/** kcal until the goal, negative when over it. null without a goal. */
export function kcalLeft(day: Day | null): number | null {
  if (!day?.goal) return null
  return Math.round(day.goal.kcal) - Math.round(total(day.entries).kcal)
}

/** Whether the day is done: "reached", "over", or null while there is room. */
export function goalState(day: Day | null): 'reached' | 'over' | null {
  const left = kcalLeft(day)
  if (left === null || left > CLOSE_KCAL) return null
  return left < -CLOSE_KCAL ? 'over' : 'reached'
}

/** Grams until the goal of a macro. null if there is no goal for it. */
export function gramsLeft(day: Day | null, macro: Macro): number | null {
  const target = day?.goal?.[macro] ?? null
  return target === null ? null : Math.max(0, target - total(day!.entries)[macro])
}

/** What the meal should have to end up at the goal, as form fields. Empty without
    a goal. Once it is reached there are no calories, only the macros still missing.

    On the first day the meals before signing up were not tracked. So a meal gets
    at most its usual part of the goal, and not everything that seems to be left. */
export function recommended(day: Day | null, meal: Meal, firstDay: boolean): Partial<Fields> {
  const left = kcalLeft(day)
  if (left === null) return {}
  const done = goalState(day) !== null
  const share = done ? 1 : shareOf(meal, day!)
  const part = (left: number, goal: number) =>
    String(Math.round(Math.min(left * share, firstDay ? (goal * SHARES[meal]) / 100 : Infinity)))

  const fields: Partial<Fields> = { kcal: done ? '' : part(left, day!.goal!.kcal) }
  for (const macro of MACROS) {
    const grams = gramsLeft(day, macro)
    if (grams !== null) fields[macro] = part(grams, day!.goal![macro]!)
  }
  return fields
}

/** What was eaten, added up. A macro that is not known counts as 0. */
export function total(foods: Goal[]): Nutrition {
  const sum = (name: keyof Nutrition) => foods.reduce((all, food) => all + (food[name] ?? 0), 0)
  return { kcal: sum('kcal'), carbs_g: sum('carbs_g'), protein_g: sum('protein_g'), fat_g: sum('fat_g') }
}

export function gramsAsFood(name: string, per100g: Nutrition, grams: number): Food {
  return {
    name,
    amount: `${grams} g`,
    kcal: (per100g.kcal * grams) / 100,
    carbs_g: (per100g.carbs_g * grams) / 100,
    protein_g: (per100g.protein_g * grams) / 100,
    fat_g: (per100g.fat_g * grams) / 100,
  }
}

/** One pack or piece of something, like an egg of 58 g. */
export interface Piece {
  unit: string
  grams: number
}

const FRACTIONS: Record<string, string> = { 0.25: '1/4', 0.5: '1/2', 0.75: '3/4' }

/** The amount is written the way the solver does it, like "1 1/2 tins (190 g)". */
export function piecesAsFood(name: string, per100g: Nutrition, count: number, piece: Piece): Food {
  const grams = Math.round(count * piece.grams * 10) / 10
  const whole = Math.floor(count)
  const fraction = FRACTIONS[count - whole]
  const number = fraction ? `${whole || ''} ${fraction}`.trim() : count
  return {
    ...gramsAsFood(name, per100g, grams),
    amount: `${number} ${piece.unit}${count > 1 ? 's' : ''} (${grams} g)`,
  }
}
