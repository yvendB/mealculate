import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Day, EntryInput, Goal } from './api.ts'
import App from './App.tsx'

const GOAL: Goal = { kcal: 2000, carbs_g: null, protein_g: 150, fat_g: null }
const LUNCH = { name: 'Lunch', kcal: 800, carbs_g: 90, protein_g: 40, fat_g: 30 }
const RICE = {
  kcal: 525,
  carbs_g: 117,
  protein_g: 10.5,
  fat_g: 1.5,
  items: [
    { product_id: '1', name: 'Rice', amount: '150 g', kcal: 525, finishes_open_pack: false, leftover_g: 0 },
  ],
}
const SKYR = {
  id: 7,
  name: 'Skyr',
  kcal: 60,
  carbs_g: 4,
  protein_g: 11,
  fat_g: 0.2,
  portions: { kind: 'pack', pack_g: 500 },
}

const SKYR_BOWL = {
  ...RICE,
  kcal: 500,
  items: [{ ...RICE.items[0], product_id: '7', name: 'Skyr', amount: '800 g', kcal: 500 }],
}

/** A small server that remembers the goal and the entries. */
function startServer(day: Day) {
  let nextId = 100
  const answer = (method: string, path: string, body: unknown): unknown => {
    if (path === '/api/account') return { email: 'me@example.com' }
    if (path === '/api/suggestions') return { suggestions: [RICE, SKYR_BOWL] }
    if (path === '/api/products') return [SKYR]
    if (path.startsWith('/api/days/')) return day
    if (path === '/api/goal') day = { ...day, goal: body as Goal }
    if (method === 'POST' && path === '/api/entries')
      day = { ...day, entries: [...day.entries, { ...(body as EntryInput), id: nextId++ }] }
    if (method === 'DELETE')
      day = { ...day, entries: day.entries.filter(({ id }) => path !== `/api/entries/${id}`) }
    return {}
  }
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (path, init) =>
      Response.json(answer(init!.method!, String(path), init!.body && JSON.parse(init!.body as string))),
    ),
  )
}

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label, { exact: false })
const fill = (label: string, value: string) => fireEvent.change(field(label), { target: { value } })
const click = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }))
const caloriesLeft = (value: string) =>
  waitFor(() => expect(field('Calories left').value).toBe(value))

beforeEach(() => {
  // Browser features that jsdom does not have.
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  Element.prototype.animate = vi.fn()
  Element.prototype.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

test('without a goal there is nothing to track, and setting one starts it', async () => {
  startServer({ goal: null, entries: [] })
  render(<App />)
  await caloriesLeft('')
  fill('Calories left', '525')
  await screen.findByText('Rice')
  expect(screen.queryByRole('button', { name: 'Choose this meal' })).toBeNull()

  await waitFor(() => expect(screen.getByText('goal').closest('button')!.disabled).toBe(false))
  fireEvent.click(screen.getByText('goal'))
  fill('Calories per day', '2200')
  await click('Save')

  await caloriesLeft('2200')
  expect(screen.getByRole('button', { name: 'Choose this meal' })).toBeTruthy()
})

test('the form starts with what is left of the goal', async () => {
  startServer({ goal: GOAL, entries: [{ ...LUNCH, id: 1 }] })
  render(<App />)

  await caloriesLeft('1200')
  expect(field('Protein').value).toBe('110')
  // No goal for carbs, so any amount is fine.
  expect(field('Carbs').value).toBe('')
})

test('an eaten suggestion is tracked, and can be removed again', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)

  await click('Choose this meal')
  await caloriesLeft('1475')
  expect(screen.getByText('525 kcal · 117 g carbs, 11 g protein, 2 g fat')).toBeTruthy()

  await click('Remove 150 g Rice')
  await caloriesLeft('2000')
})

test('another suggestion can be selected, and only that one can be chosen', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)
  const isSelected = (name: string) =>
    screen.getByRole('button', { name }).getAttribute('aria-pressed') === 'true'

  await screen.findByRole('button', { name: 'Choose this meal' })
  expect([isSelected('Select Rice'), isSelected('Select Skyr')]).toEqual([true, false])

  await click('Select Skyr')
  expect([isSelected('Select Rice'), isSelected('Select Skyr')]).toEqual([false, true])

  // There is just one of these buttons, otherwise this would fail.
  await click('Choose this meal')
  await caloriesLeft('1500')
  expect(screen.getByText('800 g Skyr')).toBeTruthy()
  // The new suggestions start with the best match again.
  await waitFor(() => expect(isSelected('Select Rice')).toBe(true))
})

test('other numbers can be tried without changing what is left', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)
  await caloriesLeft('2000')

  fill('Calories left', '600')
  expect(field('For this meal').value).toBe('600')

  await click('Back to 2000 kcal left')
  await caloriesLeft('2000')
})

test('food from the pantry is added by weight', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)
  await caloriesLeft('2000')

  fireEvent.click(screen.getByText('food'))
  await screen.findByText('Skyr')
  fill('Product', '7')
  // One pack is only the suggestion.
  expect(field('Amount').value).toBe('500')
  fill('Amount', '250')
  expect(screen.getByText('150 kcal')).toBeTruthy()
  await click('Add')

  await caloriesLeft('1850')
  expect(screen.getByText('250 g Skyr')).toBeTruthy()
})

test('calories alone are enough, also past the goal', async () => {
  startServer({ goal: GOAL, entries: [{ ...LUNCH, id: 1 }] })
  render(<App />)
  await caloriesLeft('1200')

  fireEvent.click(screen.getByText('food'))
  fireEvent.click(await screen.findByLabelText('Calories'))
  fill('Calories eaten', '1300')
  await click('Add')

  expect(await screen.findByText('You have reached your goal for today, 100 kcal over.')).toBeTruthy()
  expect(screen.getByText('1300 kcal · macros not known')).toBeTruthy()
})
