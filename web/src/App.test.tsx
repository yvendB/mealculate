import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App.tsx'

const RICE_AND_BEANS = {
  kcal: 625.4,
  carbs_g: 130,
  protein_g: 18,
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
  stubFetch(fetchMock)
  return fetchMock
}

/** Someone without a daily goal is signed in, and all other requests go to the mock. */
function stubFetch(fetchMock: typeof fetch) {
  vi.stubGlobal('fetch', (async (path, init) => {
    if (path === '/api/account') return Response.json({ email: 'me@example.com' })
    if (String(path).startsWith('/api/days/')) return Response.json({ goal: null, next_goal: null, body: null, entries: [], activities: [] })
    if (path === '/api/products') return Response.json([])
    return fetchMock(path, init)
  }) as typeof fetch)
}

async function renderApp() {
  const view = render(<App />)
  await screen.findByLabelText('Calories left', { exact: false })
  return view
}

async function openSettings() {
  fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
  await screen.findByRole('heading', { name: 'Settings' })
}

function fill(fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) {
    fireEvent.change(screen.getByLabelText(label, { exact: false }), {
      target: { value },
    })
  }
}

beforeEach(() => {
  mockApi(200, { suggestions: [] })
  // In the evening, so that dinner is next.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 29, 18) })
  // Browser features that jsdom does not have.
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  Element.prototype.animate = vi.fn()
  Element.prototype.scrollTo = vi.fn()
})

afterEach(() => {
  cleanup()
  location.hash = ''
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function sentBudgets(fetchMock: ReturnType<typeof mockApi>) {
  return fetchMock.mock.calls.map((call) => JSON.parse(call[1]!.body as string))
}

test('shows suggestions while the budget is being filled in', async () => {
  const fetchMock = mockApi(200, { suggestions: [RICE_AND_BEANS] })
  await renderApp()
  expect(fetchMock).not.toHaveBeenCalled()

  fill({ 'Calories left': '620' })

  expect(await screen.findByText('Rice')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('625 kcal')
  expect(screen.getByText('5 kcal over').className).toContain('over')
  expect(screen.getByText('Uses up the open pack')).toBeTruthy()

  // Without a goal the macros must go out as null, not as a target of 0.
  await waitFor(() =>
    expect(sentBudgets(fetchMock).at(-1)).toEqual({
      kcal: 620,
      carbs_g: null,
      protein_g: null,
      fat_g: null,
      meal: 'dinner',
    }),
  )
})

test('runs one request at a time and skips to the newest budget', async () => {
  const answers: (() => void)[] = []
  const fetchMock = vi.fn<typeof fetch>(
    () =>
      new Promise((resolve) => {
        answers.push(() => resolve(Response.json({ suggestions: [] })))
      }),
  )
  stubFetch(fetchMock)
  await renderApp()

  fill({ 'Calories left': '100' })
  fill({ 'Calories left': '200' })
  fill({ 'Calories left': '300' })
  expect(sentBudgets(fetchMock).map((b) => b.kcal)).toEqual([100])

  answers[0]()
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  expect(sentBudgets(fetchMock).map((b) => b.kcal)).toEqual([100, 300])
})

test('does not ask the API about numbers it would reject', async () => {
  const fetchMock = mockApi(200, { suggestions: [] })
  await renderApp()

  fill({ 'Calories left': '-5' })

  expect(screen.getByText(/Calories can go up to 5000/)).toBeTruthy()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('says so when nothing fits', async () => {
  mockApi(200, { suggestions: [] })
  await renderApp()

  fill({ 'Calories left': '4000' })

  expect(await screen.findByText(/Nothing in your pantry fits 4000 kcal/)).toBeTruthy()
})

test('says so when the API fails, and lets you try again', async () => {
  mockApi(500, {})
  await renderApp()

  fill({ 'Calories left': '600' })
  expect(await screen.findByText(/Could not get suggestions/)).toBeTruthy()

  mockApi(200, { suggestions: [RICE_AND_BEANS] })
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

  expect(await screen.findByText('Rice')).toBeTruthy()
})

test('switches to light mode and remembers it', async () => {
  const first = await renderApp()
  expect(document.documentElement.dataset.theme).toBe('dark')

  await openSettings()
  fireEvent.click(screen.getByRole('radio', { name: 'light' }))
  expect(document.documentElement.dataset.theme).toBe('light')

  first.unmount()
  location.hash = ''
  await renderApp()
  expect(document.documentElement.dataset.theme).toBe('light')
})

test('changes the design and remembers it', async () => {
  const first = await renderApp()
  expect(document.documentElement.dataset.design).toBe('basic')

  await openSettings()
  fireEvent.click(screen.getByRole('radio', { name: 'latte' }))
  expect(document.documentElement.dataset.design).toBe('latte')

  first.unmount()
  location.hash = ''
  await renderApp()
  expect(document.documentElement.dataset.design).toBe('latte')
})

test('switches to German and remembers it', async () => {
  mockApi(200, { suggestions: [RICE_AND_BEANS] })
  const first = await renderApp()
  await openSettings()
  fireEvent.click(screen.getByRole('radio', { name: 'Deutsch' }))
  expect(screen.getByRole('heading', { name: 'Einstellungen' })).toBeTruthy()
  expect(document.documentElement.lang).toBe('de')

  first.unmount()
  location.hash = ''
  render(<App />)
  fireEvent.change(await screen.findByLabelText('Kalorien übrig', { exact: false }), {
    target: { value: '620' },
  })
  expect(await screen.findByText('5 kcal drüber')).toBeTruthy()
  expect(screen.getByText('1/2 Dose (100 g)')).toBeTruthy()
  expect(screen.getByText('Braucht die offene Packung auf')).toBeTruthy()
})

test('a visitor can change the look, but has no goal yet', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ detail: 'Please sign in.' }, { status: 401 }))
  render(<App />)
  await screen.findByRole('button', { name: 'Sign in' })

  await openSettings()
  expect(screen.getByRole('radio', { name: 'light' })).toBeTruthy()
  expect(screen.queryByText('Daily goal')).toBeNull()

  fireEvent.click(screen.getByRole('link', { name: 'Sign in' }))
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy()
})

test('a visitor signs in first, and is asked again when the session ends', async () => {
  let signedIn = false
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (path, init) => {
      if (path === '/api/session' && init!.method === 'POST') signedIn = true
      if (path === '/api/sign-up-rules') return Response.json({})
      if (!signedIn) return Response.json({ detail: 'Please sign in.' }, { status: 401 })
      if (String(path).startsWith('/api/days/')) return Response.json({ goal: null, next_goal: null, body: null, entries: [], activities: [] })
      return Response.json({ email: 'me@example.com' })
    }),
  )
  // Strict mode as in main.tsx: it runs effects twice.
  render(<App />, { wrapper: StrictMode })

  fireEvent.change(await screen.findByLabelText('Email'), {
    target: { value: 'me@example.com' },
  })
  expect(screen.queryByText('Please sign in.')).toBeNull()
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'a password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  expect(await screen.findByRole('link', { name: 'Pantry' })).toBeTruthy()

  signedIn = false
  fill({ 'Calories left': '600' })
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy()
})

test('asks for an invite code where the server wants one', async () => {
  const sent: unknown[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (path, init) => {
      if (path === '/api/sign-up-rules') return Response.json({ invite_needed: true })
      if (init!.method === 'GET') return Response.json({}, { status: 401 })
      sent.push(JSON.parse(init!.body as string))
      return Response.json({ email: 'me@example.com' })
    }),
  )
  render(<App />)

  fireEvent.click(await screen.findByRole('button', { name: 'I am new here' }))
  await screen.findByLabelText('Invite code')
  fill({ Email: 'me@example.com', Password: 'a long password', 'Invite code': 'let-me-in' })
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByRole('link', { name: 'Pantry' })).toBeTruthy()
  expect(sent[0]).toEqual({
    email: 'me@example.com',
    password: 'a long password',
    invite_code: 'let-me-in',
    code: '',
  })
})

/** A visitor of a server that sends emails. Returns what the page has sent. */
function visitServerWithMail() {
  const sent: [path: unknown, body: unknown][] = []
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (path, init) => {
      if (path === '/api/sign-up-rules')
        return Response.json({ invite_needed: false, sends_mail: true })
      if (init!.method === 'GET') return Response.json({}, { status: 401 })
      const body = JSON.parse(init!.body as string)
      sent.push([path, body])
      if (path === '/api/email-codes') return new Response(null, { status: 204 })
      if (body.code !== '123456')
        return Response.json({ detail: 'This code is wrong or too old.' }, { status: 403 })
      return Response.json({ email: 'me@example.com' })
    }),
  )
  render(<App />)
  return sent
}

test('a new account needs the code from the email', async () => {
  const sent = visitServerWithMail()

  await screen.findByRole('button', { name: 'Forgot password?' })
  fireEvent.click(screen.getByRole('button', { name: 'I am new here' }))
  fill({ Email: 'me@example.com', Password: 'a long password' })
  fireEvent.click(await screen.findByRole('button', { name: 'Send code' }))

  expect(await screen.findByText(/We sent an email to me@example.com/)).toBeTruthy()
  fill({ 'Code from the email': '000000' })
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(await screen.findByText('This code is wrong or too old.')).toBeTruthy()

  fill({ 'Code from the email': '123456' })
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(await screen.findByRole('link', { name: 'Pantry' })).toBeTruthy()

  const account = { email: 'me@example.com', password: 'a long password', invite_code: '' }
  expect(sent.slice(0, 3)).toEqual([
    [
      '/api/email-codes',
      { purpose: 'new_account', email: 'me@example.com', invite_code: '', language: 'en' },
    ],
    ['/api/account', { ...account, code: '000000' }],
    ['/api/account', { ...account, code: '123456' }],
  ])
})

test('a forgotten password is replaced with a code', async () => {
  const sent = visitServerWithMail()

  fireEvent.click(await screen.findByRole('button', { name: 'Forgot password?' }))
  expect(screen.queryByLabelText('Password', { exact: false })).toBeNull()
  fill({ Email: 'me@example.com' })
  fireEvent.click(screen.getByRole('button', { name: 'Send code' }))

  expect(await screen.findByText(/If me@example.com has an account/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }))
  await waitFor(() => expect(sent.length).toBe(2))
  expect(sent[1]).toEqual(sent[0])

  fill({ 'Code from the email': '123456', Password: 'a longer password' })
  await waitFor(() =>
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('link', { name: 'Pantry' })).toBeTruthy()
  expect(sent[2]).toEqual([
    '/api/account/password',
    { email: 'me@example.com', password: 'a longer password', code: '123456' },
  ])
})

test('the tabs switch the page and start it at the top', async () => {
  await renderApp()
  const tab = (name: string) => screen.getByRole('link', { name })
  expect(tab('Meals').getAttribute('aria-current')).toBe('page')

  document.documentElement.scrollTop = 500
  fireEvent.click(tab('Settings'))

  expect(await screen.findByText('me@example.com')).toBeTruthy()
  expect(tab('Settings').getAttribute('aria-current')).toBe('page')
  expect(tab('Meals').getAttribute('aria-current')).toBeNull()
  expect(document.documentElement.scrollTop).toBe(0)
})

test('the tabs are smaller while scrolling down', async () => {
  await renderApp()
  const root = document.documentElement
  vi.spyOn(root, 'scrollHeight', 'get').mockReturnValue(1000)
  const isSmall = () => screen.getByRole('navigation').classList.contains('small')
  function scrollTo(y: number) {
    root.scrollTop = y
    fireEvent.scroll(window)
  }

  scrollTo(5)
  expect(isSmall()).toBe(false)
  scrollTo(100)
  expect(isSmall()).toBe(true)
  scrollTo(95)
  expect(isSmall()).toBe(true)
  scrollTo(80)
  expect(isSmall()).toBe(false)

  // Bouncing at the end is not scrolling up.
  scrollTo(1050)
  scrollTo(1000)
  expect(isSmall()).toBe(true)

  fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
  await screen.findByText('me@example.com')
  expect(isSmall()).toBe(false)
  scrollTo(100)
  expect(isSmall()).toBe(true)
  scrollTo(0)
  expect(isSmall()).toBe(false)
})

test('swiping sideways changes the page, scrolling does not', async () => {
  await renderApp()
  const main = screen.getByRole('main')
  Element.prototype.setPointerCapture = vi.fn()
  vi.spyOn(main, 'clientWidth', 'get').mockReturnValue(400)

  function swipe(...points: [x: number, y: number][]) {
    const at = ([clientX, clientY]: [number, number]) => ({
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      clientX,
      clientY,
    })
    fireEvent.pointerDown(main, at(points[0]))
    for (const point of points.slice(1)) fireEvent.pointerMove(main, at(point))
    fireEvent.pointerUp(main, at(points.at(-1)!))
  }
  const open = () => document.querySelector('[aria-current]')!.getAttribute('aria-label')

  swipe([300, 300], [295, 320], [60, 340])
  expect(document.querySelectorAll('.page')).toHaveLength(1)

  swipe([300, 300], [285, 300], [60, 300])
  await waitFor(() => expect(open()).toBe('Pantry'))
  expect(location.hash).toBe('#pantry')
  expect(document.querySelectorAll('.page')).toHaveLength(1)

  swipe([60, 300], [75, 300], [300, 300])
  await waitFor(() => expect(open()).toBe('Meals'))

  // The page that was swiped away must not come back with a tap.
  fireEvent.click(screen.getByRole('link', { name: 'Pantry' }))
  await waitFor(() => expect(open()).toBe('Pantry'))
  expect(document.querySelectorAll('.page')).toHaveLength(1)
})

test('a page that is opened again is complete right away, but not for another account', async () => {
  mockApi(200, { suggestions: [RICE_AND_BEANS] })
  await renderApp()
  fill({ 'Calories left': '620' })
  await screen.findByText('Rice')

  await openSettings()
  expect(screen.queryByText('Rice')).toBeNull()
  // From now on nothing is answered.
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  fireEvent.click(screen.getByRole('link', { name: 'Meals' }))
  await waitFor(() => expect(screen.getByText('Rice')).toBeTruthy())

  window.dispatchEvent(new Event('signed-out'))
  await screen.findByRole('button', { name: 'Sign in' })
  vi.stubGlobal('fetch', async (path: string) =>
    path === '/api/session' ? Response.json({ email: 'you@example.com' }) : new Promise(() => {}),
  )
  fill({ Email: 'you@example.com', Password: 'a password' })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  await screen.findByRole('link', { name: 'Pantry' })
  fill({ 'Calories left': '620' })
  expect(screen.queryByText('Rice')).toBeNull()
})

/** Someone who comes back from Google. Returns what the page has sent. */
function comeBackFromGoogle(pending: object | null) {
  location.hash = '#google'
  const sent: [path: unknown, body: unknown][] = []
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (path, init) => {
      if (path === '/api/google/pending' && pending) return Response.json(pending)
      if (path === '/api/google/pending')
        return Response.json(
          { detail: 'Signing in with Google did not work. Try again.' },
          { status: 403 },
        )
      if (init!.method === 'GET') return Response.json({}, { status: 401 })
      sent.push([path, JSON.parse(init!.body as string)])
      return Response.json({ email: 'me@example.com' })
    }),
  )
  render(<App />)
  return sent
}

test('creates an account with Google', async () => {
  const sent = comeBackFromGoogle({
    email: 'me@example.com',
    has_account: false,
    invite_needed: true,
  })

  await screen.findByText(/me@example.com has no Mealculate account yet/)
  fill({ 'Invite code': 'let-me-in' })
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByRole('link', { name: 'Pantry' })).toBeTruthy()
  expect(sent[0]).toEqual(['/api/google/account', { invite_code: 'let-me-in' }])
  expect(location.hash).toBe('')
})

test('connects an account with Google by its password', async () => {
  const sent = comeBackFromGoogle({
    email: 'me@example.com',
    has_account: true,
    invite_needed: true,
  })

  fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'my password' } })
  expect(screen.queryByLabelText('Invite code')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Connect Google' }))

  expect(await screen.findByRole('link', { name: 'Pantry' })).toBeTruthy()
  expect(sent[0]).toEqual(['/api/google/link', { password: 'my password' }])
})

test('says when Google did not work, and offers it again', async () => {
  comeBackFromGoogle(null)

  await screen.findByText('Signing in with Google did not work. Try again.')
  const again = screen.getByRole('link', { name: 'Continue with Google' })
  expect(again.getAttribute('href')).toBe('/api/google')
})
