import { useState } from 'react'
import type { Activity } from './api.ts'
import { Icon } from './Icon.tsx'
import { MAGNIFIER } from './icons.ts'
import { useTexts } from './language.ts'
import { findSports, type Sport } from './sports.ts'

interface Props {
  sport: Sport | null
  onChange: (sport: Sport | null) => void
  /** What can be added again with one tap. */
  recent: Activity[]
  onRepeat: (activity: Activity) => void
}

/** A search with all sports below it. Once one is chosen, only that one is left. */
export function SportField({ sport, onChange, recent, onRepeat }: Props) {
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
  const suggest = !text.trim() && recent.length > 0
  return (
    <div className="group">
      <label className="input">
        {t.sport}
        <span>
          <Icon path={MAGNIFIER} />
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
      {/* A new key scrolls back to the top. */}
      <div className="sports" key={text}>
        {suggest && (
          <>
            <p className="hint" aria-hidden="true">
              {t.recentSports}
            </p>
            <ul aria-label={t.recentSports}>
              {recent.map((one) => (
                <li key={one.id}>
                  <button type="button" onClick={() => onRepeat(one)}>
                    {t.sports[one.kind]}{' '}
                    <small>
                      {one.minutes} min · {t.intensities[one.intensity]}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
            <p className="hint" aria-hidden="true">
              {t.allSports}
            </p>
          </>
        )}
        <ul aria-label={t.sport}>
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
    </div>
  )
}
