import { expect, test } from 'vitest'
import { amountText, foodWeight, fromGrams, toGrams } from './units.ts'

test('amounts are shown in ounces', () => {
  expect(amountText('1/2 tin (128 g)', 'us')).toBe('1/2 tin (4.5 oz)')
  expect(amountText('141.7 g', 'us')).toBe('5 oz')
  expect(amountText('1/2 tin (128 g)', 'metric')).toBe('1/2 tin (128 g)')
  // Only the calories were known.
  expect(amountText('', 'us')).toBe('')
})

test('a little is not nothing', () => {
  expect(foodWeight(1, 'us')).toBe('0.1 oz')
  expect(foodWeight(0, 'us')).toBe('0 oz')
})

test('ounces that were typed in come back the same', () => {
  for (let ounces = 0.1; ounces < 70; ounces += 0.1) {
    const typed = Number(ounces.toFixed(1))
    expect(fromGrams(toGrams(typed, 'us'), 'us')).toBe(typed)
  }
})
