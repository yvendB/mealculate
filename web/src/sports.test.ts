import { expect, test } from 'vitest'
import { burnedKcal } from './sports.ts'

test('only what comes on top of resting counts', () => {
  // 8.3 of the 9.3 kcal per kg and hour
  expect(burnedKcal('running', 60, 80)).toBe(664)
  expect(burnedKcal('running', 30, 80)).toBe(332)
  expect(burnedKcal('light', 30, 60)).toBe(45)
})
