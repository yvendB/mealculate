import { useState } from 'react'
import { Icon } from './Icon.tsx'
import { useTexts } from './language.ts'
import { findSports, type Sport } from './sports.ts'

interface Props {
  sport: Sport | null
  onChange: (sport: Sport | null) => void
}

/** A search with all sports below it. Once one is chosen, only that one is left. */
export function SportField({ sport, onChange }: Props) {
  const t = useTexts()
  const [text, setText] = useState('')
  // Coming back to the search is for typing, but opening the window is not yet.
  const [again, setAgain] = useState(false)

  if (sport) {
    return (
      <div className="titled">
        <p aria-hidden="true">{t.sport}</p>
        <button
          type="button"
          className="setting"
          // The list with the last focus is gone.
          autoFocus
          aria-label={`${t.changeSport}: ${t.sports[sport]}`}
          onClick={() => {
            setText('')
            setAgain(true)
            onChange(null)
          }}
        >
          <strong>{t.sports[sport]}</strong>
        </button>
      </div>
    )
  }

  const found = findSports(text, t.sports, t.sportOtherNames)
  return (
    <div className="group">
      <label className="input">
        {t.sport}
        <span>
          <Icon path="M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 0 1 0-13zM15.5 15.5L20 20" />
          <input
            type="search"
            enterKeyHint="done"
            autoComplete="off"
            autoFocus={again}
            placeholder={t.searchSport}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              // Not for saving the form.
              event.preventDefault()
              if (text.trim()) onChange(found[0])
            }}
          />
        </span>
      </label>
      <ul className="sports" aria-label={t.sport}>
        {found.map((one) => (
          <li key={one}>
            <button type="button" onClick={() => onChange(one)}>
              {t.sports[one]}{' '}
              {t.sportOtherNames[one] && <small>{t.sportOtherNames[one]}</small>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
