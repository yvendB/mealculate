import { useEffect, useState, useSyncExternalStore } from 'react'
import { type Account, type ApiError, fetchAccount, SIGNED_OUT } from './api.ts'
import { AccountPage } from './AccountPage.tsx'
import type { Fields } from './budget.ts'
import { DesignPicker } from './DesignPicker.tsx'
import { Pantry } from './Pantry.tsx'
import { Planner } from './Planner.tsx'
import { SignIn } from './SignIn.tsx'
import { ThemeButton } from './ThemeButton.tsx'

function onHashChange(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

export default function App() {
  // The page is in the address (#pantry), so the back button works.
  const page = useSyncExternalStore(onHashChange, () => location.hash)

  const [account, setAccount] = useState<Account | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  // What the user has typed in instead of what is left of the daily goal. Kept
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

  let content = null
  if (account) {
    if (page === '#pantry') content = <Pantry />
    else if (page === '#account')
      content = <AccountPage account={account} onLeave={() => changeAccount(null)} />
    else content = <Planner edits={edits} onEdit={setEdits} />
  } else if (!loading) {
    content = <SignIn error={error} onSignedIn={changeAccount} />
  }

  return (
    <main>
      <header className="top">
        <h1>WhatFits?</h1>
        {account && (
          <a className="switch-page" href={page ? '#' : '#pantry'}>
            {page ? 'Meals' : 'Pantry'}
          </a>
        )}
        <DesignPicker />
        <ThemeButton />
      </header>

      {content}

      {account && page !== '#account' && (
        <footer>
          <a href="#account">Account: {account.email}</a>
        </footer>
      )}
    </main>
  )
}
