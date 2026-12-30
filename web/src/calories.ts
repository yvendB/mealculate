import { numberText } from './language.ts'
import type { Texts } from './texts/en.ts'
import type { SavedBody } from './api.ts'
import { KG_PER_POUND, type Units } from './units.ts'

/** How active the days are without sport, because sport is tracked on its own. */
export const ACTIVITIES = {
  sitting: 1.2,
  walking: 1.4,
  standing: 1.6,
  physical: 1.8,
}
export type DailyLife = keyof typeof ACTIVITIES

export type Direction = 'lose' | 'keep' | 'gain'

export interface Body {
  weight_kg: number
  height_cm: number
  /** null if not given. */
  age: number | null
  sex: 'female' | 'male' | null
  activity: DailyLife
  direction: Direction
  kg_per_week: number
}

/** null if something is missing that the calories depend on. */
export function complete(saved: SavedBody | null): Body | null {
  if (!saved) return null
  const { height_cm, activity, direction, kg_per_week } = saved
  if (height_cm === null || !activity || !direction || kg_per_week === null) return null
  return { ...saved, height_cm, activity, direction, kg_per_week }
}

/** Used when the age is not given. */
const TYPICAL_AGE = 30

/** A common rule of thumb: 1 kg of body weight is about 7700 kcal. */
const KCAL_PER_KG = 7700

/**
 * Calories per day. First what the body needs at rest (Mifflin-St Jeor formula),
 * times how active the days are, then more or less to gain or lose weight.
 */
export function dailyCalories(body: Body): number {
  // Without the sex: the middle between the two values of the formula.
  const constant = body.sex === 'male' ? 5 : body.sex === 'female' ? -161 : -78
  const atRest =
    10 * body.weight_kg + 6.25 * body.height_cm - 5 * (body.age ?? TYPICAL_AGE) + constant

  const sign = { lose: -1, keep: 0, gain: 1 }[body.direction]
  const change = (sign * body.kg_per_week * KCAL_PER_KG) / 7

  return Math.round((atRest * ACTIVITIES[body.activity] + change) / 10) * 10
}

/** Short warnings if the plan is not a healthy one, or ''. */
export function warning(body: Body, units: Units, t: Texts): string {
  const problem = planProblem(body, units, t)
  // Someone younger needs the warning about the plan at least as much.
  return body.age !== null && body.age < 18 ? `${t.onlyAdults} ${problem}`.trim() : problem
}

/** The limit for underweight is the one for adults. For 16 and 17 it is a bit too high,
    so they are warned a little early. */
function planProblem(body: Body, units: Units, t: Texts): string {
  const { weight_kg, height_cm, direction, kg_per_week } = body
  const bmi = weight_kg / (height_cm / 100) ** 2
  // Per week: up to 1 kg and 1% of the weight to lose, up to 0.5% to gain.
  const most = direction === 'lose' ? Math.min(1, weight_kg * 0.01) : weight_kg * 0.005

  if (direction === 'lose' && bmi < 18.5) return t.underweight
  if (direction !== 'keep' && kg_per_week > most) {
    const [limit, unit] = units === 'us' ? [most / KG_PER_POUND, 'lb'] : [most, 'kg']
    return t.tooFast(`${numberText(limit.toFixed(1), t)} ${unit}`)
  }
  if (dailyCalories(body) < 1200) return t.tooLittle
  return ''
}
