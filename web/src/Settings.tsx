import { type ReactNode, useState } from 'react'
import { apiText, type Language, LANGUAGES, TEXTS, useTexts } from './language.ts'
import { DESIGNS, type Look, THEMES } from './look.ts'
import { GoalDialog } from './GoalDialog.tsx'
import { UNITS, type Units } from './units.ts'
import { useToday } from './useToday.ts'

const UNIT_EXAMPLES = { metric: 'g, kg, cm', us: 'oz, lb, ft' }

interface ChoiceProps<T extends string> {
  name: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  className: string
  children: (option: T) => ReactNode
}

function Choice<T extends string>(props: ChoiceProps<T>) {
  const { name, options, value, onChange, className, children } = props
  return (
    <fieldset className={className}>
      <legend>{name}</legend>
      {options.map((option) => (
        <label key={option}>
          <input
            type="radio"
            name={name}
            checked={value === option}
            onChange={() => onChange(option)}
          />
          {children(option)}
        </label>
      ))}
    </fieldset>
  )
}

/** The daily goal in one row. Tapping it opens the form. */
function GoalSetting({ onSaved }: { onSaved: () => void }) {
  const t = useTexts()
  const { day, error, load } = useToday()
  const [editing, setEditing] = useState(false)
  const goal = day?.goal ?? null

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
      <p role="status">{apiText(error, t)}</p>
      {editing && (
        <GoalDialog
          goal={goal}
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
  /** A visitor has no goal yet. */
  signedIn: boolean
  onGoalSaved: () => void
}

export function Settings(props: Props) {
  const { look, units, onUnits, language, onLanguage, signedIn, onGoalSaved } = props
  const t = useTexts()
  return (
    <section className="narrow" aria-label={t.settings}>
      <h2>{t.settings}</h2>
      {signedIn && <GoalSetting onSaved={onGoalSaved} />}

      <div className="group">
        <h3>{t.language}</h3>
        <Choice
          name={t.language}
          className="two"
          options={LANGUAGES}
          value={language}
          onChange={onLanguage}
        >
          {/* In its own language, so it can be found from any other one. */}
          {(option) => <span lang={option}>{TEXTS[option].languageName}</span>}
        </Choice>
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
    </section>
  )
}
