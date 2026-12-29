import { expect, test } from 'vitest'
import { apiText } from './language.ts'
import { de } from './texts/de.ts'
import { en } from './texts/en.ts'

const API_CODE = import.meta.glob<string>('../../api/*.py', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** Every sentence the API raises as an error. */
const MESSAGES = Object.values(API_CODE).flatMap((code) =>
  [...code.matchAll(/raise (?:HTTPException\(\d+, |ValueError\()"([^"]+)"/g)].map((match) => match[1]),
)

test('every message of the API is translated', () => {
  expect(MESSAGES.length).toBeGreaterThan(10)
  // The page itself is English, so there is nothing to translate for it.
  expect(MESSAGES.filter((message) => apiText(message, en) !== message)).toEqual([])
  expect(MESSAGES.filter((message) => apiText(message, de) === message)).toEqual([])
})

test('numbers in a message are kept', () => {
  expect(apiText('stated 500 kcal but the macros imply about 210 kcal (58% apart)', de)).toBe(
    'Angegeben sind 500 kcal, die Makros ergeben aber etwa 210 kcal (58\u00a0% Unterschied)',
  )
  expect(apiText('Something new.', de)).toBe('Something new.')
})
