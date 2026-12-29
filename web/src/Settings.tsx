import { type ReactNode, useState } from 'react'
import { DESIGNS, type Look, THEMES } from './look.ts'
import { GoalDialog } from './GoalDialog.tsx'
import { useToday } from './useToday.ts'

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
  /** A visitor has no goal yet. */
  signedIn: boolean
  onGoalSaved: () => void
}

export function Settings({ look, signedIn, onGoalSaved }: Props) {
  return (
    <section className="narrow" aria-label="Settings">
      <h2>Settings</h2>
      {signedIn && <GoalSetting onSaved={onGoalSaved} />}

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
