import { useState } from 'react'
import { AccountSettings } from './AccountSettings.tsx'
import { type Account, giveConsent } from './api.ts'
import { apiText, type Language, useTexts } from './language.ts'
import { LegalLinks } from './LegalLinks.tsx'
import { Section } from './Section.tsx'

interface Props {
  account: Account
  language: Language
  onGiven: () => void
  /** Called after signing out and after deleting the account. */
  onLeave: () => void
}

/** Asks before anything about body, food and sport is stored. */
export function Consent({ account, language, onGiven, onLeave }: Props) {
  const t = useTexts()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function agree() {
    setBusy(true)
    setMessage('')
    try {
      await giveConsent()
      onGiven()
    } catch (reason) {
      setMessage((reason as Error).message)
      setBusy(false)
    }
  }

  return (
    <>
      <h2>{t.yourData}</h2>
      <p>{t.consentWhat}</p>
      <p>{t.consentAsk}</p>
      <p className="detail">{t.consentWithdraw}</p>
      <p role="status">{apiText(message, t)}</p>
      <button type="button" className="button strong" disabled={busy} onClick={agree}>
        {t.agree}
      </button>
      <Section title={t.disagree} open={false}>
        <p>{t.disagreeHelp}</p>
        <AccountSettings account={account} onLeave={onLeave} />
      </Section>
      <LegalLinks language={language} />
    </>
  )
}
