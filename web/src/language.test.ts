import { expect, test } from 'vitest'
import { apiText, LANGUAGES, TEXTS } from './language.ts'
import { de } from './texts/de.ts'

const API_CODE = import.meta.glob<string>('../../api/*.py', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** Every sentence the API raises as an error. */
const MESSAGES = Object.values(API_CODE).flatMap((code) =>
  [...code.matchAll(/(?:raise HTTPException\(\d+, |raise ValueError\(|Limit\(\d+, [\d *]+, )"([^"]+)"/g)].map((match) => match[1]),
)

test.each(LANGUAGES)('every message of the API is translated: %s', (language) => {
  expect(MESSAGES.length).toBeGreaterThan(10)
  const same = MESSAGES.filter((message) => apiText(message, TEXTS[language]) === message)
  // They already are in English.
  expect(same).toEqual(language === 'en' ? MESSAGES : [])
})

test('numbers in a message are kept', () => {
  expect(apiText('stated 500 kcal but the macros imply about 210 kcal (58% apart)', de)).toBe(
    'Angegeben sind 500 kcal, die Makros ergeben aber etwa 210 kcal (58\u00a0% Unterschied)',
  )
  expect(apiText('Something new.', de)).toBe('Something new.')
})
