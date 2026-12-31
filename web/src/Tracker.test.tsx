import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Activity, Budget, Day, Food, Goal, Meal } from './api.ts'
import App from './App.tsx'

const GOAL: Goal = { kcal: 2000, carbs_g: null, protein_g: 150, fat_g: null }
const LUNCH = { id: 1, day: '2026-12-29', meal: 'lunch' as const, name: 'Pasta', amount: '400 g', kcal: 800, carbs_g: 90, protein_g: 40, fat_g: 30 }
const RICE = {
  kcal: 525,
  carbs_g: 117,
  protein_g: 10.5,
  fat_g: 1.5,
  items: [
    {
      product_id: '1',
      name: 'Rice',
      amount: '150 g',
      grams: 150,
      step_g: 10,
      pack: null,
      kcal: 525,
      carbs_g: 117,
      protein_g: 10.5,
      fat_g: 1.5,
      finishes_open_pack: false,
      leftover_g: 0,
    },
  ],
}
const SKYR = {
  id: 7,
  name: 'Skyr',
  in_stock: true,
  kcal: 60,
  carbs_g: 4,
  protein_g: 11,
  fat_g: 0.2,
  portions: { kind: 'pack', pack_g: 500, unit: 'pack' },
}
const NUTS = { ...SKYR, id: 8, name: 'Nuts', kcal: 600, portions: { kind: 'mass' } }

const OTHER_PRODUCTS = [
  { ...SKYR, id: 1, name: 'Rice' },
  { ...SKYR, id: 2, name: 'Beans' },
  { ...SKYR, id: 3, name: 'Eggs' },
  { ...SKYR, id: 4, name: 'Oats', in_stock: false },
]

const SKYR_BOWL = {
  ...RICE,
  kcal: 500,
  items: [{ ...RICE.items[0], product_id: '7', name: 'Skyr', amount: '800 g', kcal: 500 }],
}

const EGGS_AND_CORN = {
  ...RICE,
  kcal: 325,
  items: [
    {
      ...RICE.items[0],
      product_id: '3',
      name: 'Eggs',
      amount: '3 eggs (156 g)',
      grams: 156,
      step_g: 52,
      pack: { pack_g: 52, unit: 'egg' },
      kcal: 225,
    },
    {
      ...RICE.items[0],
      product_id: '5',
      name: 'Corn',
      amount: '1 tin (150 g)',
      grams: 150,
      step_g: 75,
      pack: { pack_g: 150, unit: 'tin' },
      kcal: 100,
    },
  ],
}

/** A small server that remembers the goal and the entries. */
function startServer(start: Partial<Day>, savedMeals: { id: number }[] = [], more: typeof RICE[] = []) {
  let day: Day = { goal: null, next_goal: null, body: null, entries: [], activities: [], recent_activities: [], ...start }
  let nextId = 100
  let nuts = NUTS
  const answer = (method: string, path: string, body: unknown): unknown => {
    if (path === '/api/account') return { email: 'me@example.com' }
    if (path === '/api/suggestions') {
      const { product_ids = [] } = body as Budget
      const suggestions = [...more, RICE, SKYR_BOWL, EGGS_AND_CORN].filter(({ items }) =>
        product_ids.every((id) => items.some((item) => item.product_id === String(id))),
      )
      return { suggestions }
    }
    if (path === '/api/meals') {
      if (method === 'POST') savedMeals = [...savedMeals, body as { id: number }]
      return method === 'POST' ? body : savedMeals
    }
    if (path.startsWith('/api/meals/')) return (savedMeals = [])
    if (path === '/api/products') return [SKYR, nuts, ...OTHER_PRODUCTS]
    if (method === 'PUT' && path === '/api/products/8') return (nuts = body as typeof NUTS)
    if (method === 'GET' && path.startsWith('/api/days/')) return day
    if (path === '/api/goal') day = { ...day, goal: body as Goal }
    if (path === '/api/body') {
      day = { ...day, body: body as Day['body'] }
      return body
    }
    if (path.startsWith('/api/goal/from/')) day = { ...day, next_goal: body as Goal }
    if (method === 'POST' && path === '/api/activities') {
      const added = { ...(body as Activity), id: nextId++ }
      day = { ...day, activities: [...day.activities, added] }
      return added
    }
    if (method === 'PUT' && path.startsWith('/api/activities/')) {
      const changed = body as Activity
      const activities = day.activities.map((one) => (one.id === changed.id ? changed : one))
      day = { ...day, activities }
      return changed
    }
    if (method === 'DELETE' && path.startsWith('/api/activities/')) {
      const activities = day.activities.filter(({ id }) => path !== `/api/activities/${id}`)
      day = { ...day, activities }
      return {}
    }
    if (method === 'POST' && path === '/api/entries') {
      const { meal, foods } = body as { meal: Meal; foods: Food[] }
      const added = foods.map((food) => ({ ...food, day: '2026-12-29', meal, id: nextId++ }))
      day = { ...day, entries: [...day.entries, ...added] }
      return added
    }
    if (method === 'DELETE' && path === '/api/days/2026-12-29/lunch')
      day = { ...day, entries: day.entries.filter(({ meal }) => meal !== 'lunch') }
    else if (method === 'DELETE')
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
/** What is planned of a macro, like "83 g". */
const macro = (name: string) => screen.getByText(name, { selector: '.macro span' }).nextSibling!.textContent
const fill = (label: string, value: string) => fireEvent.change(field(label), { target: { value } })
const click = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }))
const caloriesLeft = (value: string) => screen.findByText(`of ${value} kcal left`)
const openNewGoal = () => click('Set a goal')
async function openGoal() {
  fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('button', { name: /^Daily goal \d+ kcal/ }))
}

beforeEach(() => {
  // In the evening, so that dinner is next.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 29, 18) })
  vi.stubGlobal('scrollTo', vi.fn())
  // Browser features that jsdom does not have.
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  // Every animation is over at once.
  Element.prototype.animate = vi.fn(
    () =>
      ({
        set onfinish(done: () => void) {
          done()
        },
        cancel() {},
      }) as unknown as Animation,
  )
  Element.prototype.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
})

afterEach(() => {
  cleanup()
  location.hash = ''
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('without a goal there is nothing to track, and setting one starts it', async () => {
  startServer({ goal: null, entries: [] })
  render(<App />)
  await screen.findByRole('button', { name: 'Set a goal' })
  fill('Calories left', '525')
  await screen.findByText('Rice')
  expect(screen.queryByRole('button', { name: 'Choose this meal' })).toBeNull()

  await openNewGoal()
  fill('Calories per day', '2200')
  await click('Save')

  await caloriesLeft('2200')
  expect(screen.getByRole('button', { name: 'Choose this meal' })).toBeTruthy()
})

test('every meal gets its share of what is left', async () => {
  startServer({ goal: GOAL, entries: [LUNCH] })
  render(<App />)

  // Only a snack can still follow, so dinner gets 30 of 40 parts.
  await caloriesLeft('1200')
  expect(field('For dinner').value).toBe('900')
  expect(macro('Protein')).toBe('83 g')
  // No goal for carbs, so any amount is fine.
  expect(macro('Carbs')).toBe('any')
  // Rice has 11 g of the 83 g.
  expect((await screen.findAllByText('−72 g'))[0].className).toContain('under')

  // Breakfast is unusual at that time, but dinner and a snack still follow: 25 of 65.
  fireEvent.click(screen.getByLabelText('breakfast'))
  expect(field('For breakfast').value).toBe('462')
})

test('a chosen meal is tracked, and can be opened and changed', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)

  await click('Choose this meal')
  await caloriesLeft('1475')

  await click('dinner 525 kcal')
  const dinner = screen.getByRole('dialog', { name: 'dinner' })
  expect(within(dinner).getByText('Rice')).toBeTruthy()
  expect(within(dinner).getByText('117 g')).toBeTruthy()

  // With its last food the meal is gone, too.
  await click('Remove Rice')
  await caloriesLeft('2000')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText('Nothing yet.')).toBeTruthy()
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
  expect(screen.getByRole('button', { name: 'dinner 500 kcal' })).toBeTruthy()
  // The new suggestions start with the best match again.
  await waitFor(() => expect(isSelected('Select Rice')).toBe(true))
})

test('other numbers can be tried without changing what is left', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)
  await caloriesLeft('2000')
  expect(field('For dinner').value).toBe('1500')

  fill('For dinner', '600')
  expect(field('For dinner').value).toBe('600')
  // The macros follow, and are not there to be typed in.
  expect(macro('Protein')).toBe('45 g')
  expect(screen.queryByLabelText('Protein')).toBeNull()

  await click('Back to the recommended amount')
  expect(field('For dinner').value).toBe('1500')
})

test('a dialog opens without anything in it looking chosen', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)
  await caloriesLeft('2000')
  await click('Add food')
  expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Add food' }))
})

test('max plans everything that is left of the day', async () => {
  startServer({ goal: GOAL, entries: [LUNCH] })
  render(<App />)
  await caloriesLeft('1200')
  const max = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Max: all the calories left' })

  // Also after switching to another meal, which stays selected.
  fireEvent.click(screen.getByLabelText('snack'))
  expect(field('For snack').value).toBe('300')
  fireEvent.click(max())
  expect(field('For snack').value).toBe('1200')
  expect(macro('Protein')).toBe('110 g')
  expect(macro('Carbs')).toBe('any')
  expect(max().disabled).toBe(true)

  await click('Back to the recommended amount')
  expect(field('For snack').value).toBe('300')
  expect(max().disabled).toBe(false)
})

test('there is no max once the goal is reached', async () => {
  startServer({ goal: GOAL, entries: [{ ...LUNCH, kcal: 1960 }] })
  render(<App />)

  expect(await screen.findByText('Goal reached')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Max: all the calories left' })).toBeNull()
})

test('food from the pantry is added by weight', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)
  await caloriesLeft('2000')

  await click('Add food')
  await screen.findByText('Skyr')
  fill('Product', '7')
  // One pack is only the suggestion.
  expect(field('Amount').value).toBe('1')
  fireEvent.click(screen.getByLabelText('g'))
  expect(field('Amount').value).toBe('500')
  fill('Amount', '250')
  expect(screen.getByText('150 kcal')).toBeTruthy()
  await click('Add')

  await caloriesLeft('1850')
  await click('dinner 150 kcal')
  expect(screen.getByText('250 g')).toBeTruthy()
})

test('food is added in pieces', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)
  await caloriesLeft('2000')
  await click('Add food')
  await screen.findByRole('option', { name: 'Skyr' })

  // The pantry knows what one of these weighs.
  fill('Product', '7')
  fill('Amount', '1.5')
  expect(screen.getByText('450 kcal')).toBeTruthy()
  expect(screen.queryByLabelText(/One weighs/)).toBeNull()

  // For everything else it has to be typed in.
  fill('Product', '8')
  fireEvent.click(screen.getByLabelText('piece'))
  fill('Amount', '3')
  fill('One weighs', '2')
  expect(screen.getByText('36 kcal')).toBeTruthy()
  await click('Add')

  await click('dinner 36 kcal')
  expect(screen.getByText('3 pieces (6 g)')).toBeTruthy()
  fireEvent(screen.getByRole('dialog'), new Event('close'))

  // The pantry remembers it.
  await click('Add food')
  await screen.findByRole('option', { name: 'Nuts' })
  fill('Product', '8')
  expect(field('Amount').value).toBe('1')
  expect(screen.getByText('12 kcal')).toBeTruthy()
  expect(screen.queryByLabelText(/One weighs/)).toBeNull()
})

test('several foods are collected and added together', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)
  await caloriesLeft('2000')
  await click('Add food')
  await screen.findByRole('option', { name: 'Skyr' })
  const saved = () =>
    vi.mocked(fetch).mock.calls.filter(([path]) => path === '/api/entries').map(
      ([, init]) => JSON.parse(init!.body as string).foods.map((food: Food) => food.name),
    )

  // Nothing is chosen yet.
  await click('Add more')
  expect(screen.queryByText('1 food')).toBeNull()

  fill('Product', '7')
  await click('Add more')
  await screen.findByText('1 food')
  // Ready for the next one.
  expect([field('Product').value, field('Amount').value]).toEqual(['', ''])

  fill('Product', '8')
  fill('Amount', '20')
  await click('Add more')
  await screen.findByText('2 foods')
  fireEvent.click(screen.getByLabelText('Calories'))
  fill('Calories eaten', '100')
  await click('Add more')
  await screen.findByText('3 foods')
  expect(screen.getByText('520 kcal')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Remove Nuts', hidden: true }))

  // What is still in the form counts, too.
  expect(screen.getByRole('button', { name: 'Add (2)' })).toBeTruthy()
  fill('Calories eaten', '50')
  expect(saved()).toEqual([])
  await click('Add (3)')

  await caloriesLeft('1550')
  expect(saved()).toEqual([['Skyr', 'Something else', 'Something else']])
  // Undo removes all of them.
  await click('Undo')
  await caloriesLeft('2000')
})

test('the list alone can be added, and stays if that fails', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)
  await caloriesLeft('2000')
  await click('Add food')
  await screen.findByRole('option', { name: 'Skyr' })
  fill('Product', '7')
  await click('Add more')
  await screen.findByText('1 food')

  const online = vi.mocked(fetch).getMockImplementation()!
  vi.mocked(fetch).mockImplementation(async (path, init) => {
    if (path === '/api/entries') throw new Error('offline')
    return online(path, init)
  })
  await click('Add (1)')
  await screen.findByText(/did not answer/)
  expect(screen.getByText('1 food')).toBeTruthy()

  vi.mocked(fetch).mockImplementation(online)
  await click('Add (1)')
  await caloriesLeft('1700')
})

test('calories alone are enough, also past the goal', async () => {
  startServer({ goal: GOAL, entries: [LUNCH] })
  render(<App />)
  await caloriesLeft('1200')

  await click('Add food')
  fireEvent.click(await screen.findByLabelText('Calories'))
  // Lunch was already there, so this becomes part of it.
  fireEvent.click(within(screen.getByRole('dialog')).getByLabelText('lunch'))
  fill('Calories eaten', '1300')
  await click('Add')

  const over = await screen.findByText('kcal over')
  expect(over.parentElement!.textContent).toBe('100kcal over2100 / 2000 kcal')
  await click('lunch 2100 kcal')
  // There are more macros than the 40 g that are known.
  expect(screen.getByText('40+ g')).toBeTruthy()
})

test('sparks fly for every meal, and more when it reaches the goal', async () => {
  startServer({ goal: GOAL, entries: [LUNCH] })
  render(<App />)
  await caloriesLeft('1200')
  const animate = vi.mocked(Element.prototype.animate)
  async function sparksFor(kcal: string) {
    animate.mockClear()
    await click('Add food')
    fireEvent.click(await screen.findByLabelText('Calories'))
    fill('Calories eaten', kcal)
    await click('Add')
    await waitFor(() => expect(animate).toHaveBeenCalled())
    return animate.mock.contexts.filter((one) => (one as Element).className === 'spark').length
  }

  const usual = await sparksFor('500')
  expect(usual).toBeGreaterThan(0)
  expect(await sparksFor('680')).toBeGreaterThan(usual)
  expect(screen.getByText('Goal reached')).toBeTruthy()
  // Only the food that reached it is celebrated, not what comes after.
  expect(await sparksFor('10')).toBe(usual)
  // They are gone when they have landed.
  expect(document.querySelector('.spark')).toBeNull()
})

test('the goal can be calculated', async () => {
  startServer({ goal: null, entries: [] })
  render(<App />)
  await openNewGoal()

  fill('Weight', '80')
  // Still incomplete, so nothing is filled in.
  expect(field('Calories per day').value).toBe('')
  fill('Height', '180')
  expect(field('Calories per day').value).toBe('2380')

  await click('Examples')
  const examples = within(screen.getByRole('dialog', { name: 'Your days, without sport' }))
  expect(examples.getAllByRole('listitem')).toHaveLength(4)
  fireEvent.click(examples.getByRole('button', { name: 'Close' }))
  // Only the examples are closed, and what was typed in is still there.
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(field('Weight').value).toBe('80')

  fireEvent.click(screen.getByLabelText('Lose'))
  expect(field('Calories per day').value).toBe('1830')
  fill('Per week', '1')
  expect(screen.getByText('That is fast. Up to 0.8 kg a week is healthier.')).toBeTruthy()

  fill('Per week', '0.5')
  await click('Save')
  await caloriesLeft('1830')

  // The next time only what has changed has to be typed in.
  await openGoal()
  expect(field('Weight').value).toBe('80')
  expect(field('Height').value).toBe('180')
  fill('Weight', '78')
  expect(field('Calories per day').value).toBe('1800')
})

test('the macros are shares of the calories', async () => {
  startServer({ goal: null, entries: [] })
  render(<App />)
  await openNewGoal()
  const isChosen = (name: RegExp) => screen.getByRole<HTMLInputElement>('radio', { name }).checked
  const share = (name: RegExp) =>
    within(screen.getByRole('dialog')).getByRole<HTMLInputElement>('spinbutton', { name })
  const canSave = () => !screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled

  fill('Calories per day', '2000')
  // The start for someone who has not chosen yet.
  expect(isChosen(/Balanced/)).toBe(true)
  expect(share(/^Carbs/).value).toBe('50')
  expect(screen.getByText('250 g')).toBeTruthy()

  // Without shares there is no goal for the macros, which is fine.
  for (const name of [/^Carbs/, /^Protein/, /^Fat/]) fireEvent.change(share(name), { target: { value: '' } })
  expect(isChosen(/Custom/)).toBe(true)
  expect(canSave()).toBe(true)
  fireEvent.click(screen.getByRole('radio', { name: /Balanced/ }))

  // Changing a number makes it a custom split.
  fireEvent.change(share(/^Carbs/), { target: { value: '45' } })
  expect(isChosen(/Custom/)).toBe(true)
  expect(screen.getByText('The shares have to add up to 100%, not 95%.')).toBeTruthy()
  expect(canSave()).toBe(false)
  fireEvent.change(share(/^Protein/), { target: { value: '30' } })
  await click('Save')

  // Dinner gets three quarters of the 225 g and 150 g.
  await caloriesLeft('2000')
  expect(macro('Carbs')).toBe('169 g')
  expect(macro('Protein')).toBe('113 g')

  // The shares are worked out again from the saved grams.
  await openGoal()
  expect([/^Carbs/, /^Protein/, /^Fat/].map((name) => share(name).value)).toEqual(['45', '30', '25'])
})

test('a whole meal is removed with a second tap', async () => {
  startServer({ goal: GOAL, entries: [LUNCH, { ...LUNCH, id: 2, meal: 'snack' }] })
  render(<App />)
  await caloriesLeft('400')

  await click('Remove lunch')
  expect(screen.getByText('of 400 kcal left')).toBeTruthy()
  await click('Really remove lunch?')

  await caloriesLeft('1200')
  expect(screen.getByRole('button', { name: 'snack 800 kcal' })).toBeTruthy()
})

test('a meal that could not be removed is shown again', async () => {
  startServer({ goal: GOAL, entries: [LUNCH] })
  render(<App />)
  await click('Remove lunch')

  const cancel = vi.fn()
  vi.mocked(Element.prototype.animate).mockReturnValue({ cancel } as unknown as Animation)
  vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await click('Really remove lunch?')

  await waitFor(() => expect(cancel).toHaveBeenCalled())
  expect(screen.getByRole('button', { name: 'lunch 800 kcal' })).toBeTruthy()
  expect(screen.queryByText('Lunch removed')).toBeNull()
})

test('the goal opens with its sections folded, once there is one', async () => {
  startServer({ goal: { ...GOAL, carbs_g: 250, protein_g: 125, fat_g: 56 }, entries: [] })
  render(<App />)
  await caloriesLeft('2000')
  await openGoal()

  const section = (title: string) =>
    screen.getByRole('heading', { name: title }).closest('details')!
  expect([section('Calculator').open, section('Macros').open]).toEqual([false, false])
  // What is set is still visible.
  expect(within(section('Macros')).getAllByText('Balanced')[0].closest('summary')).toBeTruthy()

  // A wrong field has to be visible, or the browser cannot point to it.
  fireEvent.invalid(within(section('Macros')).getAllByRole('spinbutton', { hidden: true })[0])
  expect(section('Macros').open).toBe(true)
})

test('in the morning the calories are spread over the whole day', async () => {
  vi.setSystemTime(new Date(2026, 11, 29, 8))
  startServer({ goal: GOAL, entries: [] })
  render(<App />)

  await caloriesLeft('2000')
  expect(field('For breakfast').value).toBe('500')
  fireEvent.click(screen.getByLabelText('dinner'))
  expect(field('For dinner').value).toBe('600')
})

test('what was just added or removed can be undone', async () => {
  startServer({ goal: GOAL, entries: [LUNCH] })
  render(<App />)

  await click('Choose this meal')
  await screen.findByText('Dinner added')
  await caloriesLeft('675')
  // On to the next meal.
  expect(field('For snack')).toBeTruthy()
  await click('Undo')
  await caloriesLeft('1200')
  expect(screen.queryByText('Dinner added')).toBeNull()

  // The message has to be inside the dialog as long as that is open.
  await click('lunch 800 kcal')
  await click('Remove Pasta')
  await screen.findByText('Pasta removed')
  await caloriesLeft('2000')
  await click('Undo')
  await caloriesLeft('1200')
  expect(screen.getByRole('button', { name: 'lunch 800 kcal' })).toBeTruthy()
})

test('close to the goal counts as reached', async () => {
  startServer({ goal: GOAL, entries: [{ ...LUNCH, kcal: 1960 }] })
  render(<App />)

  expect(await screen.findByText('Goal reached')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Choose this meal' })).toBeNull()
  // Not what is left, which would be 0, but what was eaten of the goal.
  expect(screen.getByText('1960 / 2000 kcal')).toBeTruthy()
  expect(screen.getByText('40 / 150 g')).toBeTruthy()
  // Without a goal for carbs.
  expect(screen.getByText('90 g')).toBeTruthy()
})

test('what was eaten is shown next to the goal of the day', async () => {
  startServer({ goal: GOAL, entries: [LUNCH] })
  render(<App />)

  expect(await screen.findByText('40 / 150 g')).toBeTruthy()
  // The ring is about the next meal until the goal is reached.
  expect(screen.queryByText('800 / 2000 kcal')).toBeNull()
})

test('a goal changed in the settings counts right away', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)
  await caloriesLeft('2000')
  // An amount tried for the old goal must not stay.
  fill('For dinner', '600')

  await openGoal()
  fill('Calories per day', '2400')
  await click('Save')
  expect(await screen.findByText('2400 kcal')).toBeTruthy()

  fireEvent.click(screen.getByRole('link', { name: 'Meals' }))
  await caloriesLeft('2400')
  expect(field('For dinner').value).toBe('1800')
})

test('with US units weights are ounces, pounds and feet, and are saved in metric ones', async () => {
  startServer({ goal: GOAL, entries: [LUNCH] })
  render(<App />)
  await caloriesLeft('1200')
  expect(await screen.findByText('150 g')).toBeTruthy()

  fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('radio', { name: /^US/ }))
  await click('Daily goal 2000 kcal')
  fill('Weight', '176.4')
  fill('Height', '5')
  fill('Inches', '10.87')
  // The same as 80 kg and 180 cm.
  expect(field('Calories per day').value).toBe('2380')
  fireEvent.click(screen.getByLabelText('Lose'))
  expect(field('Per week').value).toBe('1')
  fill('Per week', '3')
  expect(screen.getByText('That is fast. Up to 1.8 lb a week is healthier.')).toBeTruthy()
  // jsdom has no form method for it, so no Cancel button here.
  fireEvent(screen.getByRole('dialog'), new Event('close'))

  fireEvent.click(screen.getByRole('link', { name: 'Meals' }))
  // Something that was eaten before the switch.
  await click('lunch 800 kcal')
  expect(screen.getByText('14.1 oz')).toBeTruthy()
  fireEvent(screen.getByRole('dialog'), new Event('close'))

  await click('Add food')
  await screen.findByRole('option', { name: 'Skyr' })
  fill('Product', '7')
  fireEvent.click(screen.getByLabelText('oz'))
  expect(field('Amount').value).toBe('17.6')
  fill('Amount', '5')
  await click('Add')
  await click('dinner 85 kcal')
  expect(screen.getByText('5 oz')).toBeTruthy()
  const sent = vi.mocked(fetch).mock.calls.find(([path]) => path === '/api/entries')!
  expect(JSON.parse(sent[1]!.body as string).foods[0].amount).toBe('141.7 g')
})

test('only suggests meals with the chosen food, until something is tracked', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)
  await screen.findByRole('button', { name: 'Select Rice' })
  await click('Filter by food')
  const food = (name: string) => screen.findByRole<HTMLInputElement>('checkbox', { name })

  fireEvent.click(await food('Skyr'))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Select Rice' })).toBeNull())
  expect(screen.getByRole('button', { name: 'Select Skyr' })).toBeTruthy()
  // What has run out cannot be chosen.
  expect(screen.queryByRole('checkbox', { name: 'Oats' })).toBeNull()

  // No meal has both, and the filter is still there to change that.
  fireEvent.click(await food('Rice'))
  expect(await screen.findByText(/^No meal with Skyr \+ Rice fits 1500 kcal/)).toBeTruthy()
  expect((await food('Eggs')).disabled).toBe(false)
  fireEvent.click(await food('Beans'))
  expect((await food('Eggs')).disabled).toBe(true)

  await click('Clear')
  fireEvent.click(await food('Rice'))
  await click('Done')
  await screen.findByRole('button', { name: 'Filter by food: Rice' })
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Select Skyr' })).toBeNull())

  await click('Choose this meal')
  expect(await screen.findByRole('button', { name: 'Filter by food' })).toBeTruthy()
  expect(await screen.findByRole('button', { name: 'Select Skyr' })).toBeTruthy()
})

/** What was sent to be tracked. */
const trackedFoods = () =>
  vi
    .mocked(fetch)
    .mock.calls.filter(([path]) => path === '/api/entries')
    .map(([, init]) => (JSON.parse(init!.body as string) as { foods: Food[] }).foods)

test('a suggestion can be changed before it is tracked', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)

  // The first tap selects a meal, the second one opens it.
  await click('Select Eggs, Corn')
  expect(screen.queryByRole('dialog')).toBeNull()
  await click('Select Eggs, Corn')
  const dialog = within(screen.getByRole('dialog', { name: 'Change this meal' }))
  const calories = () => dialog.getByRole('heading', { level: 3 }).textContent

  await click('More Eggs')
  expect(dialog.getByText('4 eggs (208 g)')).toBeTruthy()
  expect(calories()).toBe('400 kcal')

  await click('Less Corn')
  expect(dialog.getByText('1/2 tin (75 g)')).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Less Corn' }).disabled).toBe(true)

  await click('Remove Corn')
  expect(dialog.queryByText('Corn')).toBeNull()
  expect(calories()).toBe('300 kcal')
  await click('Undo')
  expect(calories()).toBe('350 kcal')
  await click('Remove Corn')

  fireEvent.click(dialog.getByRole('button', { name: 'Choose this meal' }))
  await caloriesLeft('1700')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(trackedFoods()).toMatchObject([[{ name: 'Eggs', amount: '4 eggs (208 g)', kcal: 300 }]])
})

test('cancelling leaves the suggestion as it was, and nothing cannot be tracked', async () => {
  startServer({ goal: GOAL, entries: [] })
  render(<App />)

  await click('Change this meal')
  await click('More Rice')
  expect(screen.getByText('160 g')).toBeTruthy()
  await click('Remove Rice')
  const dialog = within(screen.getByRole('dialog'))
  expect(
    dialog.getByRole<HTMLButtonElement>('button', { name: 'Choose this meal' }).disabled,
  ).toBe(true)

  await click('Cancel')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText('150 g')).toBeTruthy()
  expect(trackedFoods()).toEqual([])
})

test('sport is added on top of the goal', async () => {
  startServer({ goal: { ...GOAL, carbs_g: 250 }, entries: [LUNCH] })
  render(<App />)
  await caloriesLeft('1200')

  await click('Add activity')
  await click('Running Jogging')
  fill('Duration', '30')
  fill('Weight', '80')
  expect(screen.getByText('+332 kcal')).toBeTruthy()
  await click('Add')

  await caloriesLeft('1532')
  // The macros keep their shares of the calories.
  expect(screen.getByText('90 / 292 g')).toBeTruthy()
  const list = within(screen.getByRole('region', { name: 'Activity today' }))
  expect(list.getByText('30 min · Moderate')).toBeTruthy()

  await click('Add activity')
  expect(field('Weight').value).toBe('80')
  await click('Cancel')

  await click('Remove Running')
  await click('Really remove Running?')
  await caloriesLeft('1200')
  await click('Undo')
  await caloriesLeft('1532')
})

test('the calculator remembers pounds, feet and inches', async () => {
  localStorage.setItem('units', 'us')
  const body = { weight_kg: 80, height_cm: 180, age: 30, sex: 'male', activity: 'standing', direction: 'lose', kg_per_week: 0.45359237 } as const
  startServer({ goal: GOAL, body })
  render(<App />)
  await caloriesLeft('2000')
  await openGoal()

  const values = ['Weight', 'Height', 'Inches', 'Age', 'Sex', 'Your days, without sport', 'Per week']
  expect(values.map((label) => within(screen.getByRole('group', { name: 'Calculator' })).getByLabelText<HTMLInputElement>(label, { exact: false }).value)).toEqual(
    ['176.4', '5', '10.9', '30', 'male', 'standing', '1'],
  )
})

const BODY = { weight_kg: 80, height_cm: 180, age: 30, sex: 'male', activity: 'sitting', direction: 'keep', kg_per_week: 0 } as const

async function runWith(weight: string) {
  await click('Add activity')
  await click('Running Jogging')
  fill('Duration', '60')
  fill('Weight', weight)
  await click('Add')
}

test('a new weight can change the goal from tomorrow on', async () => {
  startServer({ goal: { ...GOAL, kcal: 2140, protein_g: 107 }, body: BODY })
  render(<App />)
  await caloriesLeft('2140')

  await runWith('90')
  expect(await screen.findByText(/^With 90 kg it is 2260 kcal instead of 2140,/)).toBeTruthy()
  await click('From tomorrow')
  await screen.findByText('Running added')
  // Today only the sport counts.
  await caloriesLeft('2887')
  expect(fetch).toHaveBeenCalledWith(
    expect.stringMatching(/^\/api\/goal\/from\/\d{4}-\d\d-\d\d$/),
    expect.objectContaining({ body: JSON.stringify({ kcal: 2260, carbs_g: null, protein_g: 113, fat_g: null }) }),
  )

  // The same weight again is no reason to ask.
  await runWith('90')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  await openGoal()
  expect(screen.getByText('From tomorrow: 2260 kcal')).toBeTruthy()
})

test('the goal can also stay, and the calculator starts with the new weight', async () => {
  startServer({ goal: { ...GOAL, kcal: 2140 }, body: BODY })
  render(<App />)
  await caloriesLeft('2140')
  await runWith('90')
  await click('Keep it')
  await screen.findByText('Running added')

  await openGoal()
  // The goal itself has not changed.
  expect(field('Calories per day').value).toBe('2140')
  fireEvent.click(screen.getByText('Calculator'))
  expect(field('Weight').value).toBe('90')
  expect(field('Height').value).toBe('180')
  await waitFor(() => expect(field('Calories per day').value).toBe('2260'))
})

test('a sport is found by another name, and its intensity counts', async () => {
  startServer({ goal: GOAL, body: BODY })
  render(<App />)
  await caloriesLeft('2000')
  await click('Add activity')

  fill('Duration', '60')
  await click('Add')
  expect(screen.getByText('Choose a sport.')).toBeTruthy()

  const search = screen.getByRole('searchbox', { name: 'Sport' })
  fireEvent.change(search, { target: { value: 'weights' } })
  expect(within(screen.getByRole('list', { name: 'Sport' })).getAllByRole('button')).toHaveLength(2)
  fireEvent.keyDown(search, { key: 'Enter' })
  expect(screen.getByText('+320 kcal')).toBeTruthy()
  fireEvent.click(field('Vigorous'))
  expect(screen.getByText('+400 kcal')).toBeTruthy()

  await click('Add')
  await caloriesLeft('2400')
  expect(screen.getByText('60 min · Vigorous')).toBeTruthy()
})

test('a meal cannot be planned with more calories than the goal of the day', async () => {
  startServer({ goal: GOAL })
  render(<App />)
  await caloriesLeft('2000')
  const ring = field('kcal left')

  fireEvent.change(ring, { target: { value: '2001' } })
  expect(ring.value).toBe('2000')
  fireEvent.change(ring, { target: { value: '500' } })
  expect(ring.value).toBe('500')
})

test('a recent activity is added again with its duration and intensity', async () => {
  startServer({
    goal: GOAL,
    body: BODY,
    recent_activities: [
      { id: 1, day: '2026-12-27', kind: 'strength', intensity: 'vigorous', minutes: 60, kcal: 999 },
    ],
  })
  render(<App />)
  await caloriesLeft('2000')
  await click('Add activity')

  const search = screen.getByRole('searchbox', { name: 'Sport' })
  fireEvent.change(search, { target: { value: 'tennis' } })
  expect(screen.queryByRole('list', { name: 'Recent' })).toBeNull()
  fireEvent.change(search, { target: { value: '' } })

  await click('Gym 60 min · Vigorous')
  expect(field('Duration').value).toBe('60')
  // With the weight of today, not that of the last time.
  expect(screen.getByText('+400 kcal')).toBeTruthy()
  await click('Add')
  await caloriesLeft('2400')
})

test('an activity can be changed, and that can be undone', async () => {
  startServer({
    goal: GOAL,
    body: BODY,
    activities: [
      { id: 1, day: '2026-12-29', kind: 'strength', intensity: 'vigorous', minutes: 600, kcal: 4000 },
    ],
  })
  render(<App />)
  await caloriesLeft('6000')
  fireEvent.click(await screen.findByRole('button', { name: /^Gym 600 min/ }))
  expect(field('Duration').value).toBe('600')
  expect(field('Vigorous').checked).toBe(true)
  expect(screen.getByRole('button', { name: 'Change sport: Gym' })).toBeTruthy()

  fill('Duration', '60')
  await click('Save')
  await caloriesLeft('2400')
  expect(screen.getByText('60 min · Vigorous')).toBeTruthy()
  expect(screen.getByText('Gym changed')).toBeTruthy()

  await click('Undo')
  await caloriesLeft('6000')
})

test('sport raises the most a meal can have, and removing it lowers it again', async () => {
  startServer({
    goal: GOAL,
    activities: [{ id: 1, day: '2026-12-29', kind: 'running', intensity: 'moderate', minutes: 30, kcal: 300 }],
  })
  render(<App />)
  await caloriesLeft('2300')
  fireEvent.change(field('kcal left'), { target: { value: '9999' } })
  expect(field('kcal left').value).toBe('2300')

  await click('Remove Running')
  await click('Really remove Running?')
  await caloriesLeft('2000')
  expect(field('kcal left').value).toBe('2000')
})

test('a tap into a number selects it, the next tap does not', async () => {
  startServer({ goal: GOAL })
  render(<App />)
  await caloriesLeft('2000')
  const ring = field('kcal left')
  const select = vi.spyOn(ring, 'select')

  fireEvent.focus(ring)
  fireEvent.click(ring)
  expect(select).toHaveBeenCalledTimes(2)
  fireEvent.click(ring)
  expect(select).toHaveBeenCalledTimes(2)
})

test('other numbers stop at their limit, too', async () => {
  startServer({ goal: GOAL })
  render(<App />)
  await click('Add food')
  fireEvent.click(screen.getByLabelText('Calories', { selector: '[name=source]' }))
  fill('Calories eaten', '50000')
  expect(field('Calories eaten').value).toBe('5000')
})

const PANCAKES = {
  id: 1,
  name: 'Pancakes',
  meal: 'breakfast',
  foods: [
    { ...RICE.items[0], name: 'Banana', amount: '120 g', grams: 120, kcal: 110 },
    { name: 'Syrup', amount: '', kcal: 70, carbs_g: null, protein_g: null, fat_g: null, grams: null, step_g: null, pack: null },
  ],
}
const sent = (method: string, path: string) =>
  vi
    .mocked(fetch)
    .mock.calls.filter(([to, init]) => to === path && init!.method === method)
    .map(([, init]) => JSON.parse(init!.body as string))

test('foods that are added together can be saved as a meal', async () => {
  startServer({ goal: GOAL })
  render(<App />)
  await click('Add food')
  await screen.findByRole('option', { name: 'Skyr' })
  fill('Product', '7')
  expect(screen.queryByLabelText('Save as a meal?')).toBeNull()
  await click('Add more')
  await waitFor(() => expect(field('Product').value).toBe(''))
  fill('Product', '8')
  fill('Amount', '30')
  fireEvent.click(field('Save as a meal?'))
  expect(field('Name of the meal').placeholder).toBe('Skyr + Nuts')
  fill('Name of the meal', ' Bowl ')
  await click('Add (2)')

  await screen.findByText('Dinner added')
  const [meal] = sent('POST', '/api/meals')
  expect(meal).toMatchObject({ name: 'Bowl', meal: 'dinner' })
  expect(meal.foods).toMatchObject([
    { name: 'Skyr', grams: 500, pack: { pack_g: 500, unit: 'pack' } },
    { name: 'Nuts', grams: 30, kcal: 180, pack: null },
  ])
})

test('a saved meal is added with all its foods, or removed', async () => {
  startServer({ goal: GOAL }, [PANCAKES])
  render(<App />)
  await click('Add food')
  fireEvent.click(screen.getByRole('radio', { name: 'My meals' }))
  await click('Add')
  await screen.findByText('Choose a meal.')
  await click('Pancakes 180 kcal')
  await click('Add (2)')
  await screen.findByText('Dinner added')
  expect(sent('POST', '/api/entries')[0].foods).toMatchObject([{ name: 'Banana' }, { name: 'Syrup' }])

  await click('Add food')
  fireEvent.click(screen.getByRole('radio', { name: 'My meals' }))
  await click('Remove Pancakes')
  await click('Really remove Pancakes?')
  await screen.findByText('Pancakes removed')
  expect(screen.queryByRole('button', { name: 'Pancakes 180 kcal' })).toBeNull()
  const dialog = within(screen.getByRole('dialog', { name: 'Add food' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Undo' }))
  await screen.findByRole('button', { name: 'Pancakes 180 kcal' })
})

test('a suggested meal of my own has its name, and unknown amounts have no buttons', async () => {
  const items = PANCAKES.foods.map((food, number) => ({ ...food, product_id: `meal-1-${number}`, finishes_open_pack: false, leftover_g: 0 }))
  startServer({ goal: GOAL }, [], [{ ...RICE, name: 'Pancakes', eaten_recently: true, kcal: 180, items } as unknown as typeof RICE])
  render(<App />)
  await screen.findByText('Pancakes')
  screen.getByText('Eaten recently')
  await click('Change this meal')
  const dialog = within(screen.getByRole('dialog', { name: 'Change this meal' }))
  dialog.getByRole('button', { name: 'More Banana' })
  expect(dialog.queryByRole('button', { name: 'More Syrup' })).toBeNull()
  dialog.getByText('70 kcal')
})
