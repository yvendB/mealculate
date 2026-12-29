import { Choice } from './Choice.tsx'
import { type Language, LANGUAGES, TEXTS, useTexts } from './language.ts'

interface Props {
  language: Language
  onLanguage: (language: Language) => void
}

export function LanguageChoice({ language, onLanguage }: Props) {
  return (
    <Choice
      name={useTexts().language}
      className=""
      options={LANGUAGES}
      value={language}
      onChange={onLanguage}
    >
      {/* In its own language, so it can be found from any other one. */}
      {(option) => <span lang={option}>{TEXTS[option].languageName}</span>}
    </Choice>
  )
}
