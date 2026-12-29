import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App.tsx'

const RICE_AND_BEANS = {
  kcal: 625.4,
  carbs_g: 130,
  protein_g: 17.5,
  fat_g: 2.5,
  items: [
    {
      product_id: 'rice',
      name: 'Rice',
      amount: '150 g',
      kcal: 525,
      finishes_open_pack: false,
      leftover_g: 0,
    },
    {
      product_id: 'beans',
      name: 'Beans',
      amount: '1/2 tin (100 g)',
      kcal: 100,
      finishes_open_pack: true,
      leftover_g: 0,
    },
  ],
}

function mockApi(status: number, body: unknown) {
  const fetchMock = vi.fn<typeof fetch>(async () => Response.json(body, { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function fillAndSubmit(fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) {
    fireEvent.change(screen.getByLabelText(label, { exact: false }), {
      target: { value },
    })
  }
  fireEvent.click(screen.getByRole('button'))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('sends the budget and shows what comes back', async () => {
  const fetchMock = mockApi(200, { suggestions: [RICE_AND_BEANS] })
  render(<App />)

  fillAndSubmit({ 'Calories left': '620', Protein: '20' })

  expect(await screen.findByText('Rice')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('625 kcal')
  expect(screen.getByText('+5')).toBeTruthy()
  expect(screen.getByText('Uses up the open pack')).toBeTruthy()

  // Empty macro fields must go out as null, not as a target of 0.
  expect(JSON.parse(fetchMock.mock.calls[0][1]!.body as string)).toEqual({
    kcal: 620,
    carbs_g: null,
    protein_g: 20,
    fat_g: null,
    meal: 'dinner',
  })
})

test('says so when nothing fits', async () => {
  mockApi(200, { suggestions: [] })
  render(<App />)

  fillAndSubmit({ 'Calories left': '4000' })

  expect(await screen.findByText(/Nothing in your pantry fits 4000 kcal/)).toBeTruthy()
})

test('says so when the API fails, and lets you try again', async () => {
  mockApi(500, {})
  render(<App />)

  fillAndSubmit({ 'Calories left': '600' })

  expect(await screen.findByText(/Could not get suggestions/)).toBeTruthy()
  expect(screen.getByRole('button').hasAttribute('disabled')).toBe(false)
})
