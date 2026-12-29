import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { type Account, type ApiError, fetchAccount, SIGNED_OUT } from './api.ts'
import { AccountPage } from './AccountPage.tsx'
import type { Fields } from './budget.ts'
import { Icon } from './Icon.tsx'
import { LANGUAGES, TEXTS, TextsContext } from './language.ts'
import { useLook } from './look.ts'
import { Onboarding } from './Onboarding.tsx'
import { Pantry } from './Pantry.tsx'
import { Planner } from './Planner.tsx'
import { Settings } from './Settings.tsx'
import { SignIn } from './SignIn.tsx'
import { UNITS, UnitsContext } from './units.ts'
import { useRemembered } from './useRemembered.ts'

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

  const [account, setAccount] = useState<Account | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  // What the user has typed in instead of what is recommended. Kept
  // here so the numbers are still there after a visit to the pantry.
  const [edits, setEdits] = useState<Partial<Fields>>({})

  /** Everything of the last account has to be gone before the next one. */
  function changeAccount(next: Account | null) {
    setEdits({})
    setError('')
    setAccount(next)
    location.hash = ''
  }

  useEffect(() => {
    const onSignedOut = () => setAccount(null)
    window.addEventListener(SIGNED_OUT, onSignedOut)

    fetchAccount()
      .then(setAccount, (reason: ApiError) => {
        // For a visitor a 401 is the normal answer, not an error to show.
        if (reason.status !== 401) setError(reason.message)
      })
      .finally(() => setLoading(false))

    return () => window.removeEventListener(SIGNED_OUT, onSignedOut)
  }, [])

  const onboarding = account?.is_new ?? false
  let content = null
  if (account && onboarding) {
    content = (
      <Onboarding
        language={language}
        onLanguage={setLanguage}
        onFinished={() => changeAccount({ ...account, is_new: false })}
      />
    )
  } else if (page === '#settings' && !loading) {
    content = (
      <Settings
        look={look}
        units={units}
        onUnits={setUnits}
        language={language}
        onLanguage={setLanguage}
        signedIn={account !== null}
        onGoalSaved={() => setEdits({})}
      />
    )
  } else if (account) {
    if (page === '#pantry') content = <Pantry />
    else if (page === '#account')
      content = <AccountPage account={account} onLeave={() => changeAccount(null)} />
    else content = (
        <Planner edits={edits} onEdit={setEdits} firstDay={isToday(account.created_at)} />
      )
  } else if (!loading) {
    content = <SignIn error={error} onSignedIn={changeAccount} />
  }

  return (
    <main>
      <header className="top">
        <h1>WhatFits?</h1>
        {account && !onboarding && (
          <a className="switch-page" href={page ? '#' : '#pantry'}>
            {page ? t.mealsPage : t.pantry}
          </a>
        )}
        {!account && page === '#settings' && (
          <a className="switch-page" href="#">
            {t.signIn}
          </a>
        )}
        {!onboarding && (
          <a className="icon-button" href="#settings" aria-label={t.settings}>
            <Icon path="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </a>
        )}
      </header>

      <TextsContext value={t}>
        <UnitsContext value={units}>{content}</UnitsContext>
      </TextsContext>

      {account && !onboarding && page !== '#account' && (
        <footer>
          <a href="#account">{t.accountOf(account.email)}</a>
        </footer>
      )}
    </main>
  )
}
