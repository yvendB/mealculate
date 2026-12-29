import { expect, test } from 'vitest'
import { splitProblem, toGrams, toPercent } from './macros.ts'
import { en } from './texts/en.ts'

test('shares survive being saved as grams', () => {
  expect(toGrams([50, 25, 25], 2000)).toEqual([250, 125, 56])
  for (let kcal = 1000; kcal <= 5000; kcal += 10) {
    for (const percent of [[50, 25, 25], [20, 40, 40], [33, 33, 34], [null, 30, null]]) {
      expect(toPercent(toGrams(percent, kcal), kcal)).toEqual(percent)
    }
  }
})

test('shares have to add up, unless one is left open', () => {
  expect(splitProblem([50, 25, 25], en)).toBe('')
  expect(splitProblem([null, 30, null], en)).toBe('')
  expect(splitProblem([50, 25, 20], en)).toContain('95%')
  expect(splitProblem([80, 30, null], en)).toContain('110%')
})
