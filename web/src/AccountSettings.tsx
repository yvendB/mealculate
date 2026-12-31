import { type FormEvent, useState } from 'react'
import { type Account, deleteAccount, signOut, withdrawConsent } from './api.ts'
import { apiText, useTexts } from './language.ts'
import { Section } from './Section.tsx'

interface Props {
  account: Account
  /** Called after signing out and after deleting the account. */
  onLeave: () => void
  /** Not needed where consent is only being asked for. */
  onWithdrawn?: () => void
}

/** The last part of the settings. */
export function AccountSettings({ account, onLeave, onWithdrawn }: Props) {
  const t = useTexts()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const confirmationLabel = account.has_password ? t.yourPassword : t.yourEmail

  async function run(action: () => Promise<void>, onDone = onLeave) {
    setBusy(true)
    setMessage('')
    try {
      await action()
      onDone()
    } catch (reason) {
      setMessage((reason as Error).message)
      setBusy(false)
    }
  }

  function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const confirmation = String(new FormData(event.currentTarget).get('confirmation'))
    run(() =>
      deleteAccount(
        account.has_password ? { password: confirmation } : { email: confirmation },
      ),
    )
  }

  return (
    <div className="group">
      <h3>{t.account}</h3>
      <p>{account.email}</p>
      <button type="button" className="button" disabled={busy} onClick={() => run(signOut)}>
        {t.signOut}
      </button>
      <a className="button" href="/api/account/export" download>
        {t.downloadData}
      </a>

      {account.consent === 'given' && onWithdrawn && (
        <Section title={t.withdrawConsent} nested open={false}>
          <p>{t.withdrawConsentHelp}</p>
          <p role="status">{apiText(message, t)}</p>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => run(withdrawConsent, onWithdrawn)}
          >
            {t.withdrawConsent}
          </button>
        </Section>
      )}

      <Section title={t.deleteAccount} nested open={false}>
        <form className="group" onSubmit={remove}>
          <p>{t.deleteAccountHelp}</p>
          <div className="input">
            <span>
              <input
                type={account.has_password ? 'password' : 'email'}
                name="confirmation"
                aria-label={confirmationLabel}
                placeholder={confirmationLabel}
                required
                maxLength={200}
                autoComplete={account.has_password ? 'current-password' : 'off'}
              />
            </span>
          </div>
          <p role="status">{apiText(message, t)}</p>
          <button type="submit" className="button" disabled={busy}>
            {t.deleteAccount}
          </button>
        </form>
      </Section>
    </div>
  )
}
