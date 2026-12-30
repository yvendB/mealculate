import { useState } from 'react'
import { AccountSettings } from './AccountSettings.tsx'
import type { Account } from './api.ts'
import { Choice } from './Choice.tsx'
import { apiText, type Language, useTexts } from './language.ts'
import { LanguageChoice } from './LanguageChoice.tsx'
import { LegalLinks } from './LegalLinks.tsx'
import { DESIGNS, type Look, THEMES } from './look.ts'
import { GoalDialog } from './GoalDialog.tsx'
import { UNITS, type Units } from './units.ts'
import { useToday } from './useToday.ts'

const UNIT_EXAMPLES = { metric: 'g, kg, cm', us: 'oz, lb, ft' }

/** The daily goal in one row. Tapping it opens the form. */
function GoalSetting({ onSaved }: { onSaved: () => void }) {
  const t = useTexts()
  const { day, error, load } = useToday()
  const [editing, setEditing] = useState(false)
  const goal = day?.goal ?? null
  const next = day?.next_goal

  return (
    <>
      <button
        type="button"
        className="setting"
        // Until it has loaded nobody knows what to put into the form.
        disabled={!day}
        onClick={() => setEditing(true)}
      >
        <strong>{t.dailyGoal}</strong>{' '}
        {day && <span>{goal ? `${Math.round(goal.kcal)} kcal` : t.notSet}</span>}
      </button>
      {next && <p className="detail">{t.goalFromTomorrow(Math.round(next.kcal))}</p>}
      <p role="status">{apiText(error, t)}</p>
      {editing && (
        <GoalDialog
          goal={goal}
          body={day!.body}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            onSaved()
            load()
          }}
        />
      )}
    </>
  )
}

interface Props {
  look: Look
  units: Units
  onUnits: (units: Units) => void
  language: Language
  onLanguage: (language: Language) => void
  /** null for a visitor, who has no goal yet. */
  account: Account | null
  /** Called after signing out and after deleting the account. */
  onLeave: () => void
  onWithdrawn: () => void
  onGoalSaved: () => void
}

export function Settings(props: Props) {
  const { look, units, onUnits, language, onLanguage, account, onLeave, onWithdrawn, onGoalSaved } = props
  const t = useTexts()
  return (
    <section className="narrow" aria-label={t.settings}>
      <h2>{t.settings}</h2>
      {account && <GoalSetting onSaved={onGoalSaved} />}

      <div className="group">
        <h3>{t.language}</h3>
        <LanguageChoice language={language} onLanguage={onLanguage} />
      </div>

      <div className="group">
        <h3>{t.units}</h3>
        <Choice
          name={t.units}
          className="two splits"
          options={UNITS}
          value={units}
          onChange={onUnits}
        >
          {(option) => (
            <>
              <span>{t.unitSystems[option]}</span>
              <small>{UNIT_EXAMPLES[option]}</small>
            </>
          )}
        </Choice>
      </div>

      <div className="group">
        <h3>{t.appearance}</h3>
        <Choice
          name={t.mode}
          className="two"
          options={THEMES}
          value={look.theme}
          onChange={look.setTheme}
        >
          {(theme) => <span>{t.themes[theme]}</span>}
        </Choice>
        <Choice
          name={t.design}
          className="designs"
          options={DESIGNS}
          value={look.design}
          onChange={look.setDesign}
        >
          {(design) => (
            <>
              {/* The attribute gives the swatch the colours of its own design. */}
              <span className="swatch" data-design={design} />
              <small>{t.designs[design]}</small>
            </>
          )}
        </Choice>
      </div>

      {account && (
        <AccountSettings account={account} onLeave={onLeave} onWithdrawn={onWithdrawn} />
      )}
      {account?.consent && <LegalLinks language={language} />}
    </section>
  )
}
