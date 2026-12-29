import { type ReactNode, useState } from 'react'
import { DESIGNS, type Look, THEMES } from './look.ts'
import { GoalDialog } from './GoalDialog.tsx'
import { UNITS, type Units } from './units.ts'
import { useToday } from './useToday.ts'

const UNIT_TEXTS = {
  metric: { name: 'Metric', examples: 'g, kg, cm' },
  us: { name: 'US', examples: 'oz, lb, ft' },
}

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
        <strong>Daily goal</strong>{' '}
        {day && <span>{goal ? `${Math.round(goal.kcal)} kcal` : 'Not set'}</span>}
      </button>
      <p role="status">{error}</p>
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
  /** A visitor has no goal yet. */
  signedIn: boolean
  onGoalSaved: () => void
}

export function Settings({ look, units, onUnits, signedIn, onGoalSaved }: Props) {
  return (
    <section className="narrow" aria-label="Settings">
      <h2>Settings</h2>
      {signedIn && <GoalSetting onSaved={onGoalSaved} />}

      <div className="group">
        <h3>Units</h3>
        <Choice
          name="Units"
          className="two splits"
          options={UNITS}
          value={units}
          onChange={onUnits}
        >
          {(option) => (
            <>
              <span>{UNIT_TEXTS[option].name}</span>
              <small>{UNIT_TEXTS[option].examples}</small>
            </>
          )}
        </Choice>
      </div>

      <div className="group">
        <h3>Appearance</h3>
        <Choice
          name="Mode"
          className="two"
          options={THEMES}
          value={look.theme}
          onChange={look.setTheme}
        >
          {(theme) => <span>{theme}</span>}
        </Choice>
        <Choice
          name="Design"
          className="designs"
          options={DESIGNS}
          value={look.design}
          onChange={look.setDesign}
        >
          {(design) => (
            <>
              {/* The attribute gives the swatch the colours of its own design. */}
              <span className="swatch" data-design={design} />
              <small>{design}</small>
            </>
          )}
        </Choice>
      </div>
    </section>
  )
}
