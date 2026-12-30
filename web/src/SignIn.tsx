import { type FormEvent, useEffect, useState } from 'react'
import {
  type Account,
  createAccount,
  fetchSignUpRules,
  resetPassword,
  sendCode,
  signIn,
  type SignUpRules,
} from './api.ts'
import { GoogleButton } from './GoogleButton.tsx'
import { apiText, type Language, useTexts } from './language.ts'
import { LegalLinks } from './LegalLinks.tsx'

interface Props {
  /** Shown until the first try, for example when the API is not running. */
  error: string
  language: Language
  onSignedIn: (account: Account) => void
}

type Goal = 'signIn' | 'newAccount' | 'newPassword'

/** Signs in, creates an account, or replaces a forgotten password. The last two
    have a second step, which asks for the code from the email. */
export function SignIn({ error, language, onSignedIn }: Props) {
  const t = useTexts()
  const [goal, setGoal] = useState<Goal>('signIn')
  const [rules, setRules] = useState<SignUpRules | null>(null)
  /** Where the code was sent to. Empty in the first step. */
  const [sentTo, setSentTo] = useState('')
  const [message, setMessage] = useState(error)
  const [busy, setBusy] = useState(false)

  // Again for every form, in case the API was not running before.
  useEffect(() => {
    fetchSignUpRules().then(setRules, (reason: Error) => setMessage(reason.message))
  }, [goal])

  const isNew = goal === 'newAccount'
  const needsCode = goal === 'newPassword' || (isNew && rules?.sends_mail === true)
  const asksForPassword = goal !== 'newPassword' || sentTo !== ''

  async function run(form: HTMLFormElement, sendsCode: boolean) {
    const data = new FormData(form)
    const text = (name: string) => String(data.get(name) ?? '')
    const email = text('email')

    setBusy(true)
    setMessage('')
    try {
      if (sendsCode) {
        await sendCode(isNew ? 'new_account' : 'new_password', email, text('invite'), language)
        setSentTo(email)
        setBusy(false)
      } else if (goal === 'signIn') onSignedIn(await signIn(email, text('password')))
      else if (isNew)
        onSignedIn(await createAccount(email, text('password'), text('invite'), text('code')))
      else onSignedIn(await resetPassword(email, text('password'), text('code')))
    } catch (reason) {
      setMessage((reason as Error).message)
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    run(event.currentTarget, needsCode && !sentTo)
  }

  function open(next: Goal) {
    setGoal(next)
    setSentTo('')
    setMessage('')
  }

  const title = { signIn: t.signIn, newAccount: t.createAccount, newPassword: t.chooseNewPassword }
  const button = { ...title, newPassword: t.save }

  return (
    <form className="narrow" onSubmit={submit}>
      <h2>{title[goal]}</h2>
      {sentTo && <p>{isNew ? t.codeSent(sentTo) : t.codeSentIfKnown(sentTo)}</p>}

      {/* What is known in the second step is only hidden, so it is still sent, and
          password managers still see which email the password belongs to. */}
      <label className="input" hidden={sentTo !== ''}>
        {t.email}
        <span>
          <input type="email" name="email" required maxLength={254} autoComplete="username" />
        </span>
      </label>

      {sentTo && (
        <label className="input">
          {t.codeFromEmail}
          <span>
            {/* With one-time-code an iPhone offers the code from the email. */}
            <input
              name="code"
              required
              maxLength={20}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
            />
          </span>
        </label>
      )}

      {asksForPassword && (
        <label className="input" hidden={isNew && sentTo !== ''}>
          {goal === 'signIn' ? t.password : t.newPassword}
          <span>
            {/* The names in autoComplete let password managers fill in the right thing. */}
            <input
              type="password"
              name="password"
              required
              minLength={goal === 'signIn' ? undefined : 10}
              maxLength={200}
              autoComplete={goal === 'signIn' ? 'current-password' : 'new-password'}
            />
          </span>
        </label>
      )}

      {isNew && rules?.invite_needed && (
        <label className="input" hidden={sentTo !== ''}>
          {t.inviteCode}
          <span>
            <input name="invite" required maxLength={200} autoComplete="off" />
          </span>
        </label>
      )}

      <p role="status">{apiText(message, t)}</p>

      <button type="submit" className="button strong" disabled={busy}>
        {needsCode && !sentTo ? t.sendCode : button[goal]}
      </button>
      {sentTo ? (
        <>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={(event) => run(event.currentTarget.form!, true)}
          >
            {t.sendNewCode}
          </button>
          <button type="button" className="button" disabled={busy} onClick={() => open(goal)}>
            {t.back}
          </button>
        </>
      ) : (
        <>
          {goal === 'signIn' && rules?.sends_mail && (
            <button type="button" className="button" onClick={() => open('newPassword')}>
              {t.forgotPassword}
            </button>
          )}
          <button
            type="button"
            className="button"
            onClick={() => open(goal === 'signIn' ? 'newAccount' : 'signIn')}
          >
            {goal === 'signIn' ? t.newHere : goal === 'newAccount' ? t.haveAccount : t.back}
          </button>
          {rules?.google && goal !== 'newPassword' && <GoogleButton />}
        </>
      )}
      {rules?.legal && <LegalLinks language={language} />}
    </form>
  )
}
