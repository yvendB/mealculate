import { type Language, useTexts } from './language.ts'

/** To the pages from api/legal.py. */
export function LegalLinks({ language }: { language: Language }) {
  const t = useTexts()
  return (
    <p className="legal">
      <a href={`/imprint?lang=${language}`}>{t.imprint}</a>
      <a href={`/privacy?lang=${language}`}>{t.privacy}</a>
    </p>
  )
}
