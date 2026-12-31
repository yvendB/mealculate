import { type Budget, type Day, type Food, type Goal, type Meal, MEALS, type Nutrition } from './api.ts'

/** What is in the form right now. Text, because a field can be empty. */
export interface Fields {
  kcal: string
  carbs_g: string
  protein_g: string
  fat_g: string
  meal: Meal
}

/** What the user has changed. The macros always follow the calories. */
export type Edits = Partial<Pick<Fields, 'kcal' | 'meal'>>

export const EMPTY: Fields = {
  kcal: '',
  carbs_g: '',
  protein_g: '',
  fat_g: '',
  meal: 'dinner',
}

/** The API allows no larger meals and goals. */
export const MAX_KCAL = 5000
const MAX_GRAMS = 1000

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
    budget.kcal <= MAX_KCAL &&
    macros.every((grams) => grams === null || (grams >= 0 && grams <= MAX_GRAMS))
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

/** The same goal with other calories. The macros keep their shares of them, or else
    the calories that are new would belong to none of them. */
export function withKcal(goal: Goal, kcal: number): Goal {
  const resize = (grams: number | null) => grams && (grams * kcal) / goal.kcal
  return {
    kcal,
    carbs_g: resize(goal.carbs_g),
    protein_g: resize(goal.protein_g),
    fat_g: resize(goal.fat_g),
  }
}

/** What was burned with sport can be eaten on top, so the goal of the day grows. */
export function withSport(day: Day | null): Day | null {
  if (!day?.goal) return day
  const burned = day.activities.reduce((sum, one) => sum + one.kcal, 0)
  return { ...day, goal: withKcal(day.goal, day.goal.kcal + burned) }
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

/** The macros for another number of calories than the recommended one. Up to what is
    left of the day they get the same part of what is missing, and calories on top
    are split like the goal. */
export function macrosFor(day: Day | null, kcal: number): Partial<Fields> {
  const left = kcalLeft(day)
  if (left === null) return {}
  const done = goalState(day) !== null
  const share = done ? 0 : Math.min(kcal / left, 1)
  const onTop = withKcal(day!.goal!, done ? kcal : Math.max(kcal - left, 0))

  const fields: Partial<Fields> = {}
  for (const macro of MACROS) {
    const grams = gramsLeft(day, macro)
    if (grams !== null)
      fields[macro] = String(Math.min(Math.round(grams * share + onTop[macro]!), MAX_GRAMS))
  }
  return fields
}

/** All the calories left of the day, as a form field. null without a goal and once
    it is reached. */
export function allLeft(day: Day | null): string | null {
  const left = kcalLeft(day)
  if (left === null || goalState(day) !== null) return null
  // With a lot of sport there can be more left than one meal may have.
  return String(Math.min(left, MAX_KCAL))
}

/** The most calories one meal can be planned with: the goal of the day. */
export function mealLimit(day: Day | null): number {
  return Math.min(Math.round(day?.goal?.kcal ?? MAX_KCAL), MAX_KCAL)
}

/** What was eaten, added up. A macro that is not known counts as 0. */
export function total(foods: Goal[]): Nutrition {
  const sum = (name: keyof Nutrition) => foods.reduce((all, food) => all + (food[name] ?? 0), 0)
  return { kcal: sum('kcal'), carbs_g: sum('carbs_g'), protein_g: sum('protein_g'), fat_g: sum('fat_g') }
}

/** There can be more macros in these foods than their total says. */
export const isIncomplete = (foods: Goal[]) =>
  foods.some((food) => MACROS.some((macro) => food[macro] === null))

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
