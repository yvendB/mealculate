import { expect, test } from 'vitest'
import { type Body, dailyCalories, warning } from './calories.ts'
import { en } from './texts/en.ts'

const BODY: Body = {
  weight_kg: 80,
  height_cm: 180,
  age: 30,
  sex: 'male',
  activity: 'sitting',
  direction: 'keep',
  kg_per_week: 0,
}

test('calories follow the Mifflin-St Jeor formula', () => {
  // 10 * 80 + 6.25 * 180 - 5 * 30 + 5 = 1780 at rest, times 1.2
  expect(dailyCalories(BODY)).toBe(2140)
  expect(dailyCalories({ ...BODY, sex: 'female' })).toBe(1940)
  expect(dailyCalories({ ...BODY, sex: null })).toBe(2040)
  expect(dailyCalories({ ...BODY, age: 50 })).toBe(2020)
})

test('half a kilo a week is 550 kcal a day', () => {
  expect(dailyCalories({ ...BODY, direction: 'lose', kg_per_week: 0.5 })).toBe(1590)
  expect(dailyCalories({ ...BODY, direction: 'gain', kg_per_week: 0.5 })).toBe(2690)
})

test.each<[Partial<Body>, string]>([
  [{}, ''],
  [{ direction: 'lose', kg_per_week: 0.8 }, ''],
  [{ direction: 'lose', kg_per_week: 0.9 }, 'fast'],
  // From 100 kg on, 1 kg a week is the limit.
  [{ weight_kg: 130, direction: 'lose', kg_per_week: 1.1 }, 'fast'],
  [{ direction: 'gain', kg_per_week: 0.4 }, ''],
  [{ direction: 'gain', kg_per_week: 0.5 }, 'fast'],
  [{ weight_kg: 55, direction: 'lose', kg_per_week: 0.1 }, 'underweight'],
  [{ weight_kg: 60, height_cm: 160, sex: 'female', direction: 'lose', kg_per_week: 0.5 }, '1200'],
  [{ age: 16 }, 'adults'],
  [{ age: 16, weight_kg: 55, direction: 'lose', kg_per_week: 0.1 }, 'adults.*underweight'],
  [{ age: 16, direction: 'lose', kg_per_week: 0.9 }, 'adults.*fast'],
])('warns about unhealthy plans: %o', (change, text) => {
  expect(warning({ ...BODY, ...change }, 'metric', en)).toMatch(text ? new RegExp(text) : /^$/)
})
