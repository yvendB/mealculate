import { type CSSProperties, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { type Account, type ApiError, fetchAccount, fetchProducts, SIGNED_OUT } from './api.ts'
import type { Edits } from './budget.ts'
import { Consent } from './Consent.tsx'
import { GoogleStep } from './GoogleStep.tsx'
import { Icon } from './Icon.tsx'
import { LANGUAGES, TEXTS, TextsContext } from './language.ts'
import { useLook } from './look.ts'
import { Onboarding } from './Onboarding.tsx'
import { Pantry } from './Pantry.tsx'
import { GEAR, TABS } from './pages.ts'
import { Planner } from './Planner.tsx'
import { Settings } from './Settings.tsx'
import { SignIn } from './SignIn.tsx'
import { Tabs } from './Tabs.tsx'
import { UNITS, UnitsContext } from './units.ts'
import { forget, preload } from './useKept.ts'
import { useRemembered } from './useRemembered.ts'
import { useSwipe } from './useSwipe.ts'

function onHashChange(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

const isToday = (time: string) => new Date(time).toDateString() === new Date().toDateString()

export default function App() {
  // The page is in the address (#pantry), so the back button works.
  const page = useSyncExternalStore(onHashChange, () => location.hash)

  const look = useLook()
  const [units, setUnits] = useRemembered('units', UNITS)
  const [language, setLanguage] = useRemembered('language', LANGUAGES)
  const t = TEXTS[language]

  // Tells screen readers how to pronounce the page.
  useLayoutEffect(() => {
    document.documentElement.lang = language
  }, [language])

  // The tabs can be tapped anywhere on a page, but the next one starts at its top.
  useLayoutEffect(() => {
    document.documentElement.scrollTop = 0
  }, [page])

  const [account, setAccount] = useState<Account | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  // What the user has typed in instead of what is recommended. Kept
  // here so the numbers are still there after a visit to the pantry.
  const [edits, setEdits] = useState<Edits>({})

  /** Everything of the last account has to be gone before the next one. */
  function changeAccount(next: Account | null) {
    forget()
    setEdits({})
    setError('')
    setAccount(next)
    location.hash = ''
  }

  useEffect(() => {
    const onSignedOut = () => {
      forget()
      setAccount(null)
    }
    window.addEventListener(SIGNED_OUT, onSignedOut)

    fetchAccount()
      .then((account) => {
        setAccount(account)
        // Back from Google and already signed in, so that step is done.
        if (location.hash === '#google') location.hash = ''
      }, (reason: ApiError) => {
        // For a visitor a 401 is the normal answer, not an error to show.
        if (reason.status !== 401) setError(reason.message)
      })
      .finally(() => setLoading(false))

    return () => {
      forget()
      window.removeEventListener(SIGNED_OUT, onSignedOut)
    }
  }, [])

  // The API leads here after signing in at Google, see google_sign_in.py.
  const fromGoogle = page === '#google'
  const onboarding = account?.is_new ?? false
  // An unknown address shows the start page.
  const current = Math.max(
    // Inside of the pantry the address goes on: #pantry/grains
    TABS.findIndex((tab) => tab.page === page.split('/')[0]),
    0,
  )
  const shownInPantry = page.startsWith('#pantry/') ? page.split('/')[1] : null
  const hasTabs = account !== null && !onboarding && account.consent !== 'missing'
  useEffect(() => {
    // The first swipe to the pantry should not show an empty page.
    if (hasTabs) preload('products', fetchProducts)
  }, [hasTabs])
  const { next, handlers } = useSwipe(current, hasTabs ? TABS.length : 0, (index) => {
    // Unlike setting the hash, this does not scroll before the next page is there.
    history.pushState(null, '', TABS[index].page || location.pathname)
    window.dispatchEvent(new Event('hashchange'))
  })

  function contentOf(page: string) {
    if (account && onboarding)
      return (
        <Onboarding
          account={account}
          language={language}
          onLanguage={setLanguage}
          onConsent={() => setAccount({ ...account, consent: 'given' })}
          onFinished={() => changeAccount({ ...account, is_new: false })}
          onLeave={() => changeAccount(null)}
        />
      )
    if (account?.consent === 'missing')
      return (
        <section className="narrow" aria-label={t.yourData}>
          <Consent
            account={account}
            language={language}
            onGiven={() => changeAccount({ ...account, consent: 'given' })}
            onLeave={() => changeAccount(null)}
          />
        </section>
      )
    if (loading) return null
    if (page === '#settings')
      return (
        <Settings
          look={look}
          units={units}
          onUnits={setUnits}
          language={language}
          onLanguage={setLanguage}
          account={account}
          onLeave={() => changeAccount(null)}
          onWithdrawn={() => changeAccount({ ...account!, consent: 'missing' })}
          onGoalSaved={() => setEdits({})}
        />
      )
    if (!account && fromGoogle) return <GoogleStep onSignedIn={changeAccount} />
    if (!account) return <SignIn error={error} language={language} onSignedIn={changeAccount} />
    if (page === '#pantry') return <Pantry shown={shownInPantry} />
    return <Planner edits={edits} onEdit={setEdits} firstDay={isToday(account.created_at)} />
  }

  return (
    <main {...handlers}>
      <div className="top-edge" />
      <header className="top">
        <h1>
          <span>Meal</span>culate
        </h1>
        {hasTabs && <Tabs current={current} t={t} />}
        {!account && page === '#settings' && (
          <a className="switch-page" href="#">
            {t.signIn}
          </a>
        )}
        {!account && !loading && (
          <a className="icon-button" href="#settings" aria-label={t.settings}>
            <Icon path={GEAR} />
          </a>
        )}
      </header>

      <TextsContext value={t}>
        <UnitsContext value={units}>
          <div className="pages">
            {[current, next].map(
              (index) =>
                index !== null && (
                  // The key keeps the next page as it is when it becomes the open one.
                  <div
                    key={index}
                    className={index === current ? 'page' : 'page next'}
                    style={{ '--side': index - current } as CSSProperties}
                    inert={index !== current}
                  >
                    {contentOf(TABS[index].page)}
                  </div>
                ),
            )}
          </div>
        </UnitsContext>
      </TextsContext>
    </main>
  )
}
