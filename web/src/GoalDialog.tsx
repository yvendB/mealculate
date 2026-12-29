import { type FormEvent, useEffect, useRef, useState } from 'react'
import { type Goal, setGoal } from './api.ts'
import { NumberField } from './NumberField.tsx'

interface Props {
  goal: Goal | null
  onClose: () => void
  onSaved: () => void
}

export function GoalDialog({ goal, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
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
        kcal: Number(data.get('kcal')),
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
        <NumberField label="Calories per day" name="kcal" value={goal?.kcal} unit="kcal" min={1} max={5000} />
        <div className="columns three">
          <NumberField label="Carbs" name="carbs_g" value={goal?.carbs_g} unit="g" max={1000} optional />
          <NumberField label="Protein" name="protein_g" value={goal?.protein_g} unit="g" max={1000} optional />
          <NumberField label="Fat" name="fat_g" value={goal?.fat_g} unit="g" max={1000} optional />
        </div>
        <div className="actions">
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
