import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App.tsx'

/** A new account. Every request that changes something is kept in the list. */
function mockApi(fails: (request: string, body: { name?: string }) => boolean = () => false) {
  const sent: [request: string, body: { name?: string }][] = []
  vi.stubGlobal('fetch', (async (path, init) => {
    if (init!.method === 'GET') {
      if (path === '/api/account') return Response.json({ email: 'me@example.com', is_new: true })
      if (path === '/api/products') return Response.json([])
      return Response.json({ goal: null, next_goal: null, body: null, entries: [], activities: [] })
    }
    const request = `${init!.method} ${path}`
    const body = init!.body ? JSON.parse(init!.body as string) : {}
    if (fails(request, body)) return Response.json({ detail: 'No.' }, { status: 500 })
    sent.push([request, body])
    return path === '/api/account/onboarded'
      ? new Response(null, { status: 204 })
      : Response.json({ ...body, suggestions: [] })
  }) as typeof fetch)
  return sent
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  // Browser features that jsdom does not have.
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  Element.prototype.scrollTo = vi.fn()
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
})

afterEach(() => {
  cleanup()
  location.hash = ''
  localStorage.clear()
  vi.unstubAllGlobals()
})

test('a new account chooses the language, sets a goal and fills the pantry', async () => {
  const sent = mockApi()
  render(<App />)

  fireEvent.click(await screen.findByRole('radio', { name: 'Deutsch' }))
  expect(screen.queryByRole('link')).toBeNull()
  click('Weiter')

  fireEvent.change(screen.getByLabelText('Kalorien pro Tag', { exact: false }), {
    target: { value: '2200' },
  })
  click('Weiter')

  fireEvent.click(await screen.findByLabelText('Eier'))
  fireEvent.click(screen.getByLabelText('Butter'))
  fireEvent.click(screen.getByLabelText('Butter'))
  click('Fertig')

  expect(await screen.findByRole('link', { name: 'Vorrat' })).toBeTruthy()
  expect(sent.slice(0, 3)).toMatchObject([
    ['PUT /api/goal', { kcal: 2200 }],
    ['POST /api/products', { name: 'Eier', kcal: 143, in_stock: true }],
    ['PUT /api/account/onboarded', {}],
  ])
})

test('every step can be skipped, and trying again adds nothing twice', async () => {
  let broken = true
  const sent = mockApi((_, body) => broken && body.name === 'Apples')
  render(<App />)

  await screen.findByRole('radio', { name: 'English' })
  click('Next')
  click('Skip')
  fireEvent.click(await screen.findByLabelText('Eggs'))
  fireEvent.click(screen.getByLabelText('Apples'))
  click('Done')
  await screen.findByText('No.')

  broken = false
  click('Done')
  await screen.findByRole('link', { name: 'Pantry' })
  expect(sent.map(([request, body]) => body.name ?? request)).toEqual([
    'Eggs',
    'Apples',
    'PUT /api/account/onboarded',
  ])
})

test('scanning starts right away, on top of the form', async () => {
  mockApi()
  render(<App />)
  await screen.findByRole('radio', { name: 'English' })
  click('Next')
  click('Skip')
  click('Scan')

  // jsdom has no camera.
  await waitFor(() => expect(screen.getByText(/camera needs HTTPS/)).toBeTruthy())
  expect(screen.getByRole('dialog', { name: 'Add product' })).toBeTruthy()
})
