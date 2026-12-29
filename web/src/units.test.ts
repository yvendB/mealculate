import { expect, test } from 'vitest'
import { de } from './texts/de.ts'
import { en } from './texts/en.ts'
import { amountText, foodWeight, fromGrams, toGrams } from './units.ts'

test('amounts are shown in ounces', () => {
  expect(amountText('1/2 tin (128 g)', 'us', en)).toBe('1/2 tin (4.5\u00a0oz)')
  expect(amountText('141.7 g', 'us', en)).toBe('5\u00a0oz')
  expect(amountText('1/2 tin (128 g)', 'metric', en)).toBe('1/2 tin (128\u00a0g)')
  // Only the calories were known.
  expect(amountText('', 'us', en)).toBe('')
})

test('packs from the solver have German names', () => {
  expect(amountText('1/2 tin (128 g)', 'metric', de)).toBe('1/2 Dose (128\u00a0g)')
  expect(amountText('1 1/2 tins (384 g)', 'metric', de)).toBe('1 1/2 Dosen (384\u00a0g)')
  expect(amountText('1 Glas (128 g)', 'us', de)).toBe('1 Glas (4,5\u00a0oz)')
  expect(amountText('2 Kellen (300 g)', 'metric', de)).toBe('2 Kellen (300\u00a0g)')
  expect(amountText('2.3 eggs (133.4 g)', 'metric', de)).toBe('2,3 Eier (133,4\u00a0g)')
  expect(amountText('0.3 egg (17.4 g)', 'metric', de)).toBe('0,3 Ei (17,4\u00a0g)')
  expect(amountText('150 g', 'metric', de)).toBe('150\u00a0g')
})

test('a little is not nothing', () => {
  expect(foodWeight(1, 'us', en)).toBe('0.1\u00a0oz')
  expect(foodWeight(0, 'us', en)).toBe('0\u00a0oz')
})

test('ounces that were typed in come back the same', () => {
  for (let ounces = 0.1; ounces < 70; ounces += 0.1) {
    const typed = Number(ounces.toFixed(1))
    expect(fromGrams(toGrams(typed, 'us'), 'us')).toBe(typed)
  }
})
