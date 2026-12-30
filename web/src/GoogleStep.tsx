import { type FormEvent, useEffect, useState } from 'react'
import {
  type Account,
  createGoogleAccount,
  fetchPendingGoogle,
  linkGoogle,
  type PendingGoogle,
} from './api.ts'
import { GoogleButton } from './GoogleButton.tsx'
import { apiText, useTexts } from './language.ts'

/** Where Google sends people back to who are not signed in yet. Asks for what is
    missing: the password of the account they already have, or a yes to a new one. */
export function GoogleStep({ onSignedIn }: { onSignedIn: (account: Account) => void }) {
  const t = useTexts()
  const [pending, setPending] = useState<PendingGoogle | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchPendingGoogle().then(setPending, (reason: Error) => setMessage(reason.message))
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setMessage('')
    try {
      onSignedIn(
        pending!.has_account
          ? await linkGoogle(String(data.get('password')))
          : await createGoogleAccount(String(data.get('invite') ?? '')),
      )
    } catch (reason) {
      setMessage((reason as Error).message)
      setBusy(false)
    }
  }

  const status = <p role="status">{apiText(message, t)}</p>
  const back = (
    <a className="button" href="#">
      {t.back}
    </a>
  )

  if (!pending)
    return (
      message && (
        <div className="narrow">
          <h2>{t.signIn}</h2>
          {status}
          <GoogleButton />
          {back}
        </div>
      )
    )

  const { email, has_account, invite_needed } = pending
  const title = has_account ? t.connectGoogle : t.createAccount
  return (
    <form className="narrow" onSubmit={submit}>
      <h2>{title}</h2>
      <p>{has_account ? t.googleKnownAccount(email) : t.googleNewAccount(email)}</p>

      {has_account && (
        <>
          {/* Tells password managers which password to fill in. */}
          <input type="email" value={email} readOnly hidden autoComplete="username" />
          <label className="input">
            {t.password}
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
        </>
      )}

      {!has_account && invite_needed && (
        <label className="input">
          {t.inviteCode}
          <span>
            <input name="invite" required maxLength={200} autoComplete="off" />
          </span>
        </label>
      )}

      {status}
      <button type="submit" className="button strong" disabled={busy}>
        {title}
      </button>
      {back}
    </form>
  )
}
