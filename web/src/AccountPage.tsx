import { type FormEvent, useState } from 'react'
import { type Account, deleteAccount, signOut } from './api.ts'
import { apiText, useTexts } from './language.ts'
import { Section } from './Section.tsx'

interface Props {
  account: Account
  /** Called after signing out and after deleting the account. */
  onLeave: () => void
}

export function AccountPage({ account, onLeave }: Props) {
  const t = useTexts()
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
    <section className="narrow" aria-label={t.account}>
      <h2>{t.account}</h2>
      <p>{account.email}</p>
      <button type="button" className="button strong" disabled={busy} onClick={() => run(signOut)}>
        {t.signOut}
      </button>
      <a className="button" href="/api/account/export" download>
        {t.downloadData}
      </a>

      <Section title={t.deleteAccount} open={false}>
        <form className="group" onSubmit={remove}>
          <p>{t.deleteAccountHelp}</p>
          <label className="input">
            {t.yourPassword}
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
          <p role="status">{apiText(message, t)}</p>
          <button type="submit" className="button" disabled={busy}>
            {t.deleteAccount}
          </button>
        </form>
      </Section>
    </section>
  )
}
