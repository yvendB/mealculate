import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Day, Entry } from './api.ts'
import { macrosFor, recommended } from './budget.ts'

const goal = { kcal: 2000, carbs_g: null, protein_g: 150, fat_g: null }
const NOTHING_YET: Day = { goal, entries: [], next_goal: null, body: null, activities: [], recent_activities: [] }
const ate = (kcal: number): Day => ({
  goal,
  entries: [{ meal: 'lunch', kcal, carbs_g: null, protein_g: null, fat_g: null } as Entry],
  next_goal: null, body: null,
  activities: [],
  recent_activities: [],
})

// In the evening, so that dinner and a snack are still to come.
beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 11, 29, 18) }))
afterEach(() => void vi.useRealTimers())

test('in the evening dinner gets most of what is left', () => {
  expect(recommended(NOTHING_YET, 'dinner', false)).toEqual({ kcal: '1500', protein_g: '113' })
})

test('on the first day a meal gets no more than its usual part', () => {
  expect(recommended(NOTHING_YET, 'dinner', true)).toEqual({ kcal: '600', protein_g: '45' })
  // 400 kcal are left, three quarters of them for dinner.
  expect(recommended(ate(1600), 'dinner', true).kcal).toBe('300')
})

test('the macros follow other calories', () => {
  // 1000 kcal and all of the 150 g are left.
  expect(macrosFor(ate(1000), 500)).toEqual({ protein_g: '75' })
  expect(macrosFor(ate(1000), 1000)).toEqual({ protein_g: '150' })
  // More than what is left is split like the goal: 150 g for 2000 kcal.
  expect(macrosFor(ate(1000), 1400)).toEqual({ protein_g: '180' })
  // The goal is reached, so all of it is on top.
  expect(macrosFor(ate(1980), 400)).toEqual({ protein_g: '30' })
  expect(macrosFor(null, 400)).toEqual({})
})
