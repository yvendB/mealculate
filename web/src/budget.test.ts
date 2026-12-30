import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Day, Entry } from './api.ts'
import { recommended } from './budget.ts'

const goal = { kcal: 2000, carbs_g: null, protein_g: 150, fat_g: null }
const NOTHING_YET: Day = { goal, entries: [], next_goal: null, body: null, activities: [] }
const ate = (kcal: number): Day => ({
  goal,
  entries: [{ meal: 'lunch', kcal, carbs_g: null, protein_g: null, fat_g: null } as Entry],
  next_goal: null, body: null,
  activities: [],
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
