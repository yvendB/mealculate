import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App.tsx'

/** An account that has not agreed yet. The changes that are sent are kept in the list. */
function mockApi(account: { is_new: boolean } | null) {
  const sent: string[] = []
  let consent = 'missing'
  vi.stubGlobal('fetch', (async (path, init) => {
    if (path === '/api/sign-up-rules') return Response.json({ legal: true })
    if (path === '/api/account')
      return account
        ? Response.json({ ...account, email: 'me@example.com', consent })
        : Response.json({}, { status: 401 })
    if (path === '/api/products') return Response.json([])
    if (init!.method !== 'GET') sent.push(`${init!.method} ${path}`)
    if (path === '/api/account/consent') {
      consent = init!.method === 'PUT' ? 'given' : 'missing'
      return new Response(null, { status: 204 })
    }
    return Response.json({ goal: null, next_goal: null, body: null, entries: [], activities: [], suggestions: [] })
  }) as typeof fetch)
  return sent
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  // Browser features that jsdom does not have.
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  Element.prototype.scrollTo = vi.fn()
})

afterEach(() => {
  cleanup()
  location.hash = ''
  localStorage.clear()
  vi.unstubAllGlobals()
})

test('nothing works until someone agrees, and withdrawing asks again', async () => {
  location.hash = '#settings'
  const sent = mockApi({ is_new: false })
  render(<App />)

  await screen.findByRole('heading', { name: 'Your data' })
  expect(screen.queryByRole('link', { name: 'Pantry' })).toBeNull()
  // Saying no is possible as well.
  screen.getByRole('button', { name: 'Sign out', hidden: true })
  click('I agree')

  await screen.findByRole('link', { name: 'Pantry' })
  expect(sent[0]).toBe('PUT /api/account/consent')

  location.hash = '#settings'
  fireEvent.click(await screen.findByRole('button', { name: 'Withdraw consent', hidden: true }))
  await screen.findByRole('heading', { name: 'Your data' })
  expect(sent).toContain('DELETE /api/account/consent')
})

test('a new account is asked in its language, before the goal', async () => {
  mockApi({ is_new: true })
  render(<App />)

  fireEvent.click(await screen.findByRole('radio', { name: 'Deutsch' }))
  click('Weiter')
  click('Ich willige ein')

  await waitFor(() => screen.getByLabelText('Schritt 3 von 4', { selector: 'section' }))
  screen.getByRole('heading', { name: 'Tagesziel' })
})

test('visitors find the legal notice and the privacy policy', async () => {
  mockApi(null)
  render(<App />)

  const link = await screen.findByRole('link', { name: 'Legal notice' })
  expect(link.getAttribute('href')).toBe('/imprint?lang=en')
  expect(screen.getByRole('link', { name: 'Privacy policy' }).getAttribute('href')).toBe('/privacy?lang=en')
})
