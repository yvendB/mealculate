import { numberText } from './language.ts'
import type { Texts } from './texts/en.ts'
import { KG_PER_POUND, type Units } from './units.ts'

export const ACTIVITIES = [
  { factor: 1.2, name: 'sitting' },
  { factor: 1.375, name: 'light' },
  { factor: 1.55, name: 'active' },
  { factor: 1.725, name: 'veryActive' },
] as const

export type Direction = 'lose' | 'keep' | 'gain'

export interface Body {
  weightKg: number
  heightCm: number
  /** null if not given. */
  age: number | null
  sex: 'female' | 'male' | null
  /** One of the factors above. */
  activity: number
  direction: Direction
  kgPerWeek: number
}

/** Used when the age is not given. */
const TYPICAL_AGE = 30

/** A common rule of thumb: 1 kg of body weight is about 7700 kcal. */
const KCAL_PER_KG = 7700

/**
 * Calories per day. First what the body needs at rest (Mifflin-St Jeor formula),
 * times how active someone is, then more or less to gain or lose weight.
 */
export function dailyCalories(body: Body): number {
  // Without the sex: the middle between the two values of the formula.
  const constant = body.sex === 'male' ? 5 : body.sex === 'female' ? -161 : -78
  const atRest =
    10 * body.weightKg + 6.25 * body.heightCm - 5 * (body.age ?? TYPICAL_AGE) + constant

  const sign = { lose: -1, keep: 0, gain: 1 }[body.direction]
  const change = (sign * body.kgPerWeek * KCAL_PER_KG) / 7

  return Math.round((atRest * body.activity + change) / 10) * 10
}

/** A short warning if the plan is not a healthy one, or ''. */
export function warning(body: Body, units: Units, t: Texts): string {
  const { weightKg, heightCm, age, direction, kgPerWeek } = body
  const bmi = weightKg / (heightCm / 100) ** 2
  // Per week: up to 1 kg and 1% of the weight to lose, up to 0.5% to gain.
  const most = direction === 'lose' ? Math.min(1, weightKg * 0.01) : weightKg * 0.005

  if (age !== null && age < 18) return t.onlyAdults
  if (direction === 'lose' && bmi < 18.5) return t.underweight
  if (direction !== 'keep' && kgPerWeek > most) {
    const [limit, unit] = units === 'us' ? [most / KG_PER_POUND, 'lb'] : [most, 'kg']
    return t.tooFast(`${numberText(limit.toFixed(1), t)} ${unit}`)
  }
  if (dailyCalories(body) < 1200) return t.tooLittle
  return ''
}
