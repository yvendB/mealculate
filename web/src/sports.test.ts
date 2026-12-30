import { expect, test } from 'vitest'
import { burnedKcal, findSports } from './sports.ts'
import { de } from './texts/de.ts'

test('only what comes on top of resting counts', () => {
  // 8.3 of the 9.3 kcal per kg and hour
  expect(burnedKcal('running', 'moderate', 60, 80)).toBe(664)
  expect(burnedKcal('running', 'moderate', 30, 80)).toBe(332)
  expect(burnedKcal('running', 'light', 30, 80)).toBe(260)
  expect(burnedKcal('other', 'light', 30, 60)).toBe(45)
})

test.each([
  ['jogg', ['running', 'other']],
  ['lauf', ['running', 'crossCountrySkiing', 'iceSkating', 'other']],
  ['GYM', ['strength', 'other']],
  // Without the umlaut
  ['korpergewicht', ['calisthenics', 'other']],
  ['quidditch', ['other']],
])('finds a sport by any of its names: %s', (text, sports) => {
  expect(findSports(text, de.sports, de.sportOtherNames)).toEqual(sports)
})

test('without a search all sports are there, by their name', () => {
  const all = findSports('', de.sports, de.sportOtherNames).map((sport) => de.sports[sport])
  expect(all[0]).toBe('Aerobic')
  expect(all.at(-1)).toBe('Andere Sportart')
  expect(all.length).toBeGreaterThan(30)
})
