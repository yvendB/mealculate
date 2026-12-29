import { expect, test } from 'vitest'
import { packAmount } from './portions.ts'

test('writes packs like the solver', () => {
  const tin = { pack_g: 190, unit: 'tin' }
  expect([0.25, 1, 1.5, 3].map((count) => packAmount(count, tin))).toEqual([
    '1/4 tin (48 g)',
    '1 tin (190 g)',
    '1 1/2 tins (285 g)',
    '3 tins (570 g)',
  ])
})
