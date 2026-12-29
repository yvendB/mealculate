import { type FormEvent, useState } from 'react'
import { type Account, deleteAccount, signOut } from './api.ts'
import { Section } from './Section.tsx'

interface Props {
  account: Account
  /** Called after signing out and after deleting the account. */
  onLeave: () => void
}

export function AccountPage({ account, onLeave }: Props) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try {
      await action()
      onLeave()
    } catch (reason) {
      setMessage((reason as Error).message)
      setBusy(false)
    }
  }

  function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get('password'))
    run(() => deleteAccount(password))
  }

  return (
    <section className="narrow" aria-label="Account">
      <h2>Account</h2>
      <p>{account.email}</p>
      <button type="button" className="button strong" disabled={busy} onClick={() => run(signOut)}>
        Sign out
      </button>
      <a className="button" href="/api/account/export" download>
        Download my data
      </a>

      <Section title="Delete account" open={false}>
        <form className="group" onSubmit={remove}>
          <p>This deletes your account, your pantry and everything you tracked for good.</p>
          <label className="input">
            Your password
            <span>
              <input
                type="password"
                name="password"
                required
                maxLength={200}
                autoComplete="current-password"
              />
            </span>
          </label>
          <p role="status">{message}</p>
          <button type="submit" className="button" disabled={busy}>
            Delete account
          </button>
        </form>
      </Section>
    </section>
  )
}
