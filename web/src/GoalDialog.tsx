import { type FormEvent, useEffect, useRef, useState } from 'react'
import { type Goal, setGoal } from './api.ts'
import { GoalCalculator } from './GoalCalculator.tsx'
import { Icon } from './Icon.tsx'
import { NumberField } from './NumberField.tsx'

interface Props {
  goal: Goal | null
  onClose: () => void
  onSaved: () => void
}

export function GoalDialog({ goal, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [kcal, setKcal] = useState(goal ? String(goal.kcal) : '')
  // Someone without a goal probably does not know the number yet.
  const [calculating, setCalculating] = useState(goal === null)
  const [warning, setWarning] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => dialog.current!.showModal(), [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const macro = (name: string) => (data.get(name) === '' ? null : Number(data.get(name)))
    setBusy(true)
    try {
      await setGoal({
        kcal: Number(kcal),
        carbs_g: macro('carbs_g'),
        protein_g: macro('protein_g'),
        fat_g: macro('fat_g'),
      })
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
        <div className="barcode">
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
                  setWarning('')
                }}
              />
              kcal
            </span>
          </label>
          {!calculating && (
            <button type="button" className="button" onClick={() => setCalculating(true)}>
              Calculate
            </button>
          )}
        </div>
        {calculating && (
          <GoalCalculator
            onResult={(result, resultWarning) => {
              setKcal(String(result))
              setWarning(resultWarning)
            }}
          />
        )}
        <div className="columns three">
          <NumberField label="Carbs" name="carbs_g" value={goal?.carbs_g} unit="g" max={1000} optional />
          <NumberField label="Protein" name="protein_g" value={goal?.protein_g} unit="g" max={1000} optional />
          <NumberField label="Fat" name="fat_g" value={goal?.fat_g} unit="g" max={1000} optional />
        </div>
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
          <button type="submit" className="button strong" disabled={busy}>
            Save
          </button>
        </div>
      </form>
    </dialog>
  )
}
