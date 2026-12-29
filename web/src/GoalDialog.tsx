import { type FormEvent, useEffect, useRef, useState } from 'react'
import { type Goal, setGoal } from './api.ts'
import { GoalCalculator } from './GoalCalculator.tsx'
import { Icon } from './Icon.tsx'
import { Section } from './Section.tsx'
import { splitProblem, SPLITS, toGrams, toPercent } from './macros.ts'

interface Props {
  goal: Goal | null
  onClose: () => void
  onSaved: () => void
}

export function GoalDialog({ goal, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const firstShare = useRef<HTMLInputElement>(null)
  const [kcal, setKcal] = useState(goal ? String(goal.kcal) : '')
  // The shares of carbs, protein and fat in percent. Empty means no goal.
  const [shares, setShares] = useState(() =>
    goal
      ? toPercent([goal.carbs_g, goal.protein_g, goal.fat_g], goal.kcal).map((share) =>
          String(share ?? ''),
        )
      : ['', '', ''],
  )
  const [custom, setCustom] = useState(false)
  const [bodyWarning, setBodyWarning] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => dialog.current!.showModal(), [])

  const percent = shares.map((text) => (text === '' ? null : Number(text)))
  const grams = toGrams(percent, Number(kcal))
  const problem = splitProblem(percent)
  const warning = problem || bodyWarning
  const split = custom ? undefined : SPLITS.find((one) => one.percent.join() === shares.join())

  let summary = 'No goal'
  if (split) summary = split.name
  else if (shares.some((share) => share !== '')) summary = shares.map((share) => share || '–').join('/')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const [carbs_g, protein_g, fat_g] = grams
    setBusy(true)
    try {
      await setGoal({ kcal: Number(kcal), carbs_g, protein_g, fat_g })
      onSaved()
    } catch (reason) {
      setMessage((reason as Error).message)
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} aria-label="Daily goal" onClose={onClose}>
      <form onSubmit={save}>
        <h2>Daily goal</h2>
        <label className="input">
          Calories per day
          <span>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              required
              min={1}
              max={5000}
              value={kcal}
              onChange={(event) => {
                setKcal(event.target.value)
                setBodyWarning('')
              }}
            />
            kcal
          </span>
        </label>
        {/* Someone without a goal probably does not know the number yet. */}
        <Section title="Calculator" open={goal === null}>
          <GoalCalculator
            onResult={(result, warning) => {
              setKcal(String(result))
              setBodyWarning(warning)
            }}
          />
        </Section>
        <Section title="Macros" summary={summary} open={problem !== ''}>
          <fieldset className="splits">
            <legend>Macros</legend>
            <label>
              <input
                type="radio"
                name="split"
                checked={!split}
                onChange={() => {
                  setCustom(true)
                  firstShare.current!.select()
                }}
              />
              <span>Custom</span>
            </label>
            {SPLITS.map((option) => (
              <label key={option.name}>
                <input
                  type="radio"
                  name="split"
                  checked={split === option}
                  onChange={() => {
                    setCustom(false)
                    setShares(option.percent.map(String))
                  }}
                />
                <span>{option.name}</span>
                <small>{option.percent.join('/')}</small>
              </label>
            ))}
          </fieldset>
          <div className="columns three">
            {['Carbs', 'Protein', 'Fat'].map((label, index) => (
              <label className="input" key={label}>
                {label}
                <span>
                  <input
                    ref={index === 0 ? firstShare : undefined}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    placeholder="any"
                    value={shares[index]}
                    onChange={(event) => {
                      setCustom(true)
                      setShares(shares.with(index, event.target.value))
                    }}
                  />
                  %
                </span>
                <small>{grams[index] === null ? '–' : `${grams[index]} g`}</small>
              </label>
            ))}
          </div>
        </Section>
        <div className="actions">
          {/* Always there, so that a screen reader notices when it gets a text. */}
          <p role="status" className={warning && 'warning-box'}>
            {warning && <Icon path="M12 4L2.5 20h19L12 4zM12 10v4M12 17v.01" />}
            {warning}
          </p>
          <p role="status">{message}</p>
          <button type="button" className="button" onClick={() => dialog.current!.close()}>
            Cancel
          </button>
          <button type="submit" className="button strong" disabled={busy || problem !== ''}>
            Save
          </button>
        </div>
      </form>
    </dialog>
  )
}
