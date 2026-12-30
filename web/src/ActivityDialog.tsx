import { type FormEvent, useEffect, useRef, useState } from 'react'
import { type Activity, addActivity, type SavedBody, setBody } from './api.ts'
import { apiText, useTexts } from './language.ts'
import { openDialog } from './openDialog.ts'
import { burnedKcal, INTENSITIES, type Kind, SPORTS } from './sports.ts'
import { KG_PER_POUND, oneDecimal, useUnits } from './units.ts'

interface Props {
  /** With the last weight. null if it is not known yet. */
  body: SavedBody | null
  onClose: () => void
  /** With the body if its weight has changed. */
  onSaved: (activity: Activity, newBody: SavedBody | null) => void
}

/** Adds sport by its kind or intensity, and how long it took. */
export function ActivityDialog({ body, onClose, onSaved }: Props) {
  const t = useTexts()
  const units = useUnits()
  const kgPerUnit = units === 'us' ? KG_PER_POUND : 1
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => openDialog(dialog.current!), [])

  const [kind, setKind] = useState<Kind | ''>('')
  const [minutes, setMinutes] = useState('')
  const [lastWeight] = useState(body ? String(oneDecimal(body.weight_kg / kgPerUnit)) : '')
  const [weight, setWeight] = useState(lastWeight)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  // Not converted from what is shown, because that is rounded.
  const kg = body && weight === lastWeight ? body.weight_kg : Number(weight) * kgPerUnit
  const kcal = kind && burnedKcal(kind, Number(minutes), kg)

  const options = (kinds: object) =>
    (Object.keys(kinds) as Kind[]).map((kind) => (
      <option key={kind} value={kind}>
        {t.sports[kind]}
      </option>
    ))

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!kind || !kcal) return
    setBusy(true)
    try {
      // The calculator for the goal starts with it the next time.
      const newBody = kg === body?.weight_kg ? null : await setBody({ ...body, weight_kg: kg })
      onSaved(await addActivity({ kind, minutes: Number(minutes), kcal }), newBody)
    } catch (reason) {
      setMessage((reason as Error).message)
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} aria-label={t.addActivity} onClose={onClose}>
      <form onSubmit={save}>
        <h2>{t.addActivity}</h2>
        <label className="input">
          {t.sportOrIntensity}
          <span>
            <select
              required
              value={kind}
              onChange={(event) => setKind(event.target.value as Kind | '')}
            >
              <option value="">{t.choose}</option>
              <optgroup label={t.intensity}>{options(INTENSITIES)}</optgroup>
              <optgroup label={t.sport}>{options(SPORTS)}</optgroup>
            </select>
          </span>
        </label>
        <label className="input">
          {t.duration}
          <span>
            <input
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={1440}
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
            />
            min
          </span>
        </label>
        <label className="input">
          {t.weight}
          <span>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              required
              min={Math.ceil(30 / kgPerUnit)}
              max={Math.floor(300 / kgPerUnit)}
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
            />
            {units === 'us' ? 'lb' : 'kg'}
          </span>
        </label>
        {/* Until the weight is known, the goal is from before sport was tracked. */}
        {!body && <p className="detail">{t.sportInGoal}</p>}
        <div className="actions">
          <p role="status">{apiText(message, t) || (kcal ? `+${kcal} kcal` : '')}</p>
          <button type="button" className="button" onClick={() => dialog.current!.close()}>
            {t.cancel}
          </button>
          <button type="submit" className="button strong" disabled={busy}>
            {t.add}
          </button>
        </div>
      </form>
    </dialog>
  )
}
