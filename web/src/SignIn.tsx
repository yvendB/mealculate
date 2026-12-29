import { type FormEvent, useState } from 'react'
import { type Account, createAccount, fetchSignUpRules, signIn } from './api.ts'
import { apiText, useTexts } from './language.ts'

interface Props {
  /** Shown until the first try, for example when the API is not running. */
  error: string
  onSignedIn: (account: Account) => void
}

export function SignIn({ error, onSignedIn }: Props) {
  const t = useTexts()
  const [isNew, setIsNew] = useState(false)
  const [inviteNeeded, setInviteNeeded] = useState(false)
  const [message, setMessage] = useState(error)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const text = (name: string) => String(data.get(name) ?? '')

    setBusy(true)
    setMessage('')
    try {
      onSignedIn(
        isNew
          ? await createAccount(text('email'), text('password'), text('invite'))
          : await signIn(text('email'), text('password')),
      )
    } catch (reason) {
      setMessage((reason as Error).message)
      setBusy(false)
    }
  }

  function switchForm() {
    setIsNew(!isNew)
    setMessage('')
    if (!isNew)
      fetchSignUpRules()
        .then((rules) => setInviteNeeded(rules.invite_needed))
        .catch((reason: Error) => setMessage(reason.message))
  }

  return (
    <form className="narrow" onSubmit={submit}>
      <h2>{isNew ? t.createAccount : t.signIn}</h2>
      <label className="input">
        {t.email}
        <span>
          <input type="email" name="email" required maxLength={254} autoComplete="username" />
        </span>
      </label>
      <label className="input">
        {isNew ? t.newPassword : t.password}
        <span>
          {/* The names in autoComplete let password managers fill in the right thing. */}
          <input
            type="password"
            name="password"
            required
            minLength={isNew ? 10 : undefined}
            maxLength={200}
            autoComplete={isNew ? 'new-password' : 'current-password'}
          />
        </span>
      </label>

      {isNew && inviteNeeded && (
        <label className="input">
          {t.inviteCode}
          <span>
            <input name="invite" required maxLength={200} autoComplete="off" />
          </span>
        </label>
      )}

      <p role="status">{apiText(message, t)}</p>

      <button type="submit" className="button strong" disabled={busy}>
        {isNew ? t.createAccount : t.signIn}
      </button>
      <button type="button" className="button" onClick={switchForm}>
        {isNew ? t.haveAccount : t.newHere}
      </button>
    </form>
  )
}
