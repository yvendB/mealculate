import { type FormEvent, useState } from 'react'
import { type Account, createAccount, signIn } from './api.ts'

interface Props {
  /** Shown until the first try, for example when the API is not running. */
  error: string
  onSignedIn: (account: Account) => void
}

export function SignIn({ error, onSignedIn }: Props) {
  const [isNew, setIsNew] = useState(false)
  const [message, setMessage] = useState(error)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const send = isNew ? createAccount : signIn

    setBusy(true)
    setMessage('')
    try {
      onSignedIn(await send(String(data.get('email')), String(data.get('password'))))
    } catch (reason) {
      setMessage((reason as Error).message)
      setBusy(false)
    }
  }

  return (
    <form className="narrow" onSubmit={submit}>
      <h2>{isNew ? 'Create account' : 'Sign in'}</h2>
      <label className="input">
        Email
        <span>
          <input type="email" name="email" required maxLength={254} autoComplete="username" />
        </span>
      </label>
      <label className="input">
        {isNew ? 'Password (at least 10 characters)' : 'Password'}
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

      <p role="status">{message}</p>

      <button type="submit" className="button strong" disabled={busy}>
        {isNew ? 'Create account' : 'Sign in'}
      </button>
      <button
        type="button"
        className="button"
        onClick={() => {
          setIsNew(!isNew)
          setMessage('')
        }}
      >
        {isNew ? 'I already have an account' : 'I am new here'}
      </button>
    </form>
  )
}
