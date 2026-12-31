import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Product } from './api.ts'
import { Pantry } from './Pantry.tsx'
import { UnitsContext } from './units.ts'

const SKYR: Product = {
  id: 7,
  name: 'Skyr',
  barcode: null,
  in_stock: true,
  kcal: 62,
  carbs_g: 4,
  protein_g: 11,
  fat_g: 0.2,
  portions: { kind: 'mass', step_g: 25, min_g: 100, max_g: 300 },
  meals: ['breakfast', 'snack'],
  warnings: [],
}

/** Answers each kind of request with a fixed [status, body]. */
function mockApi(answers: Record<string, [number, unknown]>) {
  const fetchMock = vi.fn<typeof fetch>(async (path, init) => {
    const [status, body] = answers[`${init!.method} ${path}`]
    return new Response(status === 204 ? null : JSON.stringify(body), { status })
  })
  vi.stubGlobal('fetch', fetchMock)

  /** The bodies that were sent with one kind of request. */
  return (request: string) =>
    fetchMock.mock.calls
      .filter(([path, init]) => `${init!.method} ${path}` === request)
      .map(([, init]) => init!.body && JSON.parse(init!.body as string))
}

function fill(fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) {
    fireEvent.change(screen.getByLabelText(new RegExp(`^${label.replace(/[()]/g, '\\$&')}`)), { target: { value } })
  }
}

beforeEach(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  Element.prototype.animate = vi.fn(
    () => ({ finished: Promise.resolve(), cancel() {} }) as unknown as Animation,
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('switching a product off keeps everything else as it was', async () => {
  const sent = mockApi({
    'GET /api/products': [200, [SKYR]],
    'PUT /api/products/7': [200, SKYR],
  })
  render(<Pantry shown="all" />)

  fireEvent.click(await screen.findByRole('switch', { name: 'Skyr in stock' }))

  await waitFor(() => expect(sent('GET /api/products')).toHaveLength(2))
  expect(sent('PUT /api/products/7')).toEqual([{ ...SKYR, in_stock: false }])
})

test('adds a product that is sold in packs', async () => {
  const sent = mockApi({
    'GET /api/products': [200, []],
    'POST /api/products': [201, SKYR],
  })
  render(<Pantry shown="all" />)

  fireEvent.click(screen.getByRole('button', { name: 'Add product' }))
  fireEvent.click(screen.getByLabelText('In packs or pieces'))
  fill({
    Name: 'Beans',
    kcal: '100',
    Carbs: '13',
    Protein: '7',
    Fat: '0.5',
    Called: 'tin',
    'One weighs': '255',
    'Can be split': '0.5',
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(sent('POST /api/products')).toEqual([
    {
      name: 'Beans',
      barcode: null,
      in_stock: true,
      kcal: 100,
      carbs_g: 13,
      protein_g: 7,
      fat_g: 0.5,
      portions: { kind: 'pack', pack_g: 255, unit: 'tin', fraction: 0.5, max_packs: 1, open_g: 0 },
      meals: ['lunch', 'dinner'],
      category: null,
    },
  ])
})

test('fills in what is known about a barcode', async () => {
  const nutrition = { kcal: 62, carbs_g: 4, protein_g: 11, fat_g: 0.2 }
  mockApi({
    'GET /api/products': [200, []],
    'GET /api/barcodes/4006381333931': [
      200,
      { barcode: '4006381333931', name: 'Skyr (Brand)', pack_g: 400, nutrition },
    ],
  })
  render(<Pantry shown="all" />)

  fireEvent.click(screen.getByRole('button', { name: 'Add product' }))
  fill({ 'Barcode (optional)': '4006381333931' })
  fireEvent.click(screen.getByRole('button', { name: 'Look up' }))

  expect(await screen.findByDisplayValue('Skyr (Brand)')).toBeTruthy()
  expect(screen.getByLabelText<HTMLInputElement>(/^Protein/).value).toBe('11')
  expect(screen.getByLabelText<HTMLInputElement>(/^Barcode/).value).toBe('4006381333931')
})

test('keeps the form open when the API refuses the values', async () => {
  mockApi({
    'GET /api/products': [200, [SKYR]],
    'PUT /api/products/7': [
      422,
      { detail: [{ msg: 'Value error, The largest amount is less than the smallest one.' }] },
    ],
  })
  render(<Pantry shown="all" />)

  fireEvent.click(await screen.findByText('Skyr'))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(
    await screen.findByText('The largest amount is less than the smallest one.'),
  ).toBeTruthy()
  expect(screen.getByDisplayValue('Skyr')).toBeTruthy()
})

test('asks before it deletes', async () => {
  const sent = mockApi({
    'GET /api/products': [200, [SKYR]],
    'DELETE /api/products/7': [204, null],
  })
  render(<Pantry shown="all" />)

  fireEvent.click(await screen.findByText('Skyr'))
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
  expect(sent('DELETE /api/products/7')).toHaveLength(0)

  fireEvent.click(screen.getByRole('button', { name: 'Delete for good?' }))
  await waitFor(() => expect(sent('DELETE /api/products/7')).toHaveLength(1))
})

test('the bin in the list removes a product with a second tap, and that can be undone', async () => {
  const sent = mockApi({
    'GET /api/products': [200, [SKYR]],
    'DELETE /api/products/7': [204, null],
    'POST /api/products': [201, SKYR],
  })
  render(<Pantry shown="all" />)

  fireEvent.click(await screen.findByRole('button', { name: 'Remove Skyr' }))
  expect(sent('DELETE /api/products/7')).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'Really remove Skyr?' }))
  await screen.findByText('Skyr removed')
  expect(sent('DELETE /api/products/7')).toHaveLength(1)

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(screen.queryByText('Skyr removed')).toBeNull())
  expect(sent('POST /api/products')).toEqual([SKYR])
})

test('a product that could not be removed stays in the list', async () => {
  mockApi({
    'GET /api/products': [200, [SKYR]],
    'DELETE /api/products/7': [500, { detail: 'Something went wrong.' }],
  })
  render(<Pantry shown="all" />)

  fireEvent.click(await screen.findByRole('button', { name: 'Remove Skyr' }))
  fireEvent.click(screen.getByRole('button', { name: 'Really remove Skyr?' }))
  await screen.findByText('Something went wrong.')
  expect(screen.getByText('Skyr').closest('li')!.dataset.removing).toBeUndefined()
  expect(screen.queryByText('Skyr removed')).toBeNull()
})

test('several products can be selected, switched off, and that can be undone', async () => {
  const rice = { ...SKYR, id: 8, name: 'Rice' }
  const oats = { ...SKYR, id: 9, name: 'Oats', in_stock: false }
  const sent = mockApi({
    'GET /api/products': [200, [SKYR, rice, oats]],
    'PUT /api/products/7': [200, SKYR],
    'PUT /api/products/8': [200, rice],
  })
  render(<Pantry shown="all" />)
  await screen.findByText('Skyr')
  fireEvent.click(screen.getByRole('button', { name: 'Select' }))
  for (const name of ['Skyr', 'Rice', 'Oats']) fireEvent.click(screen.getByText(name))
  expect(screen.getByText('3 selected')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Switch off' }))
  // Oats were off before.
  await screen.findByText('2 foods switched off')
  expect(sent('PUT /api/products/7')).toEqual([{ ...SKYR, in_stock: false }])
  expect(screen.queryByText('3 selected')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(sent('PUT /api/products/8')).toEqual([{ ...rice, in_stock: false }, rice]))
})

test('holding a product starts the selection, which can be removed', async () => {
  const sent = mockApi({
    'GET /api/products': [200, [SKYR, { ...SKYR, id: 8, name: 'Rice' }]],
    'DELETE /api/products/7': [204, null],
    'DELETE /api/products/8': [204, null],
  })
  render(<Pantry shown="all" />)
  const skyr = (await screen.findByText('Skyr')).closest('button')!
  // jsdom has no isPrimary.
  const down = new MouseEvent('pointerdown', { bubbles: true })
  Object.assign(down, { isPrimary: true })
  fireEvent(skyr, down)
  await screen.findByText('1 selected')
  // The click after it must neither open the product nor take it out again.
  fireEvent.click(skyr)
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(screen.getByText('Rice'))

  fireEvent.click(screen.getByRole('button', { name: 'Remove 2 foods' }))
  fireEvent.click(screen.getByRole('button', { name: 'Really remove 2 foods?' }))
  await screen.findByText('2 foods removed')
  expect(sent('DELETE /api/products/7')).toHaveLength(1)
  expect(sent('DELETE /api/products/8')).toHaveLength(1)
})

test('products are listed by category, and a heading goes with its last one', async () => {
  const rice: Product = { ...SKYR, id: 8, name: 'Rice', category: 'grains' }
  mockApi({
    'GET /api/products': [200, [{ ...SKYR, id: 9, name: 'Mix' }, rice, { ...SKYR, category: 'dairy_eggs' }]],
    'DELETE /api/products/8': [204, null],
  })
  render(<Pantry shown="all" />)
  await screen.findByText('Rice')
  const lines = () => screen.getAllByRole('listitem').map((row) => row.querySelector('h3, .name')!.textContent)
  expect(lines()).toEqual(['Dairy & eggs', 'Skyr', 'Grains & potatoes', 'Rice', 'Other', 'Mix'])

  // What was removed is not in the next answer of the API.
  vi.mocked(fetch).mockImplementation(async (_, init) =>
    init!.method === 'DELETE' ? new Response(null, { status: 204 }) : new Response('[]', { status: 500 }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Remove Rice' }))
  fireEvent.click(screen.getByRole('button', { name: 'Really remove Rice?' }))
  await waitFor(() => expect(lines()).toEqual(['Dairy & eggs', 'Skyr', 'Other', 'Mix']))
})

test('the pantry starts with a tile for every category', async () => {
  mockApi({
    'GET /api/products': [200, [SKYR, { ...SKYR, id: 8, name: 'Rice', category: 'grains' }]],
    'POST /api/products': [201, { ...SKYR, id: 9, name: 'Oats', category: 'grains' }],
  })
  const { rerender } = render(<Pantry shown={null} />)

  const tile = await screen.findByRole('link', { name: 'Grains & potatoes 1 product' })
  expect(tile.getAttribute('href')).toBe('#pantry/grains')
  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '#pantry/grains',
    '#pantry/other',
    '#pantry/all',
  ])
  expect(screen.queryByText('Rice')).toBeNull()

  rerender(<Pantry shown="grains" />)
  expect(screen.getByRole('heading', { name: 'Grains & potatoes' })).toBeTruthy()
  expect(screen.getByText('Rice')).toBeTruthy()
  expect(screen.queryByText('Skyr')).toBeNull()

  // A new product goes there, unless something else is known.
  fireEvent.click(screen.getByRole('button', { name: 'Add product' }))
  expect(screen.getByLabelText<HTMLSelectElement>('Category').value).toBe('grains')
})

test('the tiles are back when the last product of a category is gone', async () => {
  location.hash = '#pantry/grains'
  mockApi({ 'GET /api/products': [200, [SKYR]] })
  render(<Pantry shown="grains" />)
  await waitFor(() => expect(location.hash).toBe('#pantry'))
})

test('in ounces only the weight that was changed is saved differently', async () => {
  const sent = mockApi({
    'GET /api/products': [200, [SKYR]],
    'PUT /api/products/7': [200, SKYR],
  })
  render(
    <UnitsContext value="us">
      <Pantry shown="all" />
    </UnitsContext>,
  )

  expect(await screen.findByText('62 kcal per 100 g · 3.5 to 10.6 oz')).toBeTruthy()
  fireEvent.click(screen.getByText('Skyr'))
  fireEvent.change(screen.getByLabelText(/^To/), { target: { value: '10' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => expect(sent('PUT /api/products/7')).toHaveLength(1))
  expect(sent('PUT /api/products/7')[0].portions).toEqual({
    kind: 'mass',
    step_g: 25,
    min_g: 100,
    max_g: 283.5,
    piece_g: null,
  })
})
