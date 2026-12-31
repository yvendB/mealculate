import { type FormEvent, useEffect, useRef, useState } from 'react'
import { type Activity, addActivity, changeActivity, type SavedBody, setBody } from './api.ts'
import { Choice } from './Choice.tsx'
import { apiText, useTexts } from './language.ts'
import { NumberInput } from './NumberInput.tsx'
import { openDialog } from './openDialog.ts'
import { SportField } from './SportField.tsx'
import { burnedKcal, INTENSITIES, type Intensity, type Sport } from './sports.ts'
import { KG_PER_POUND, oneDecimal, useUnits } from './units.ts'

interface Props {
  /** The one to change. Without it, a new one is added. */
  activity: Activity | null
  /** Sports of the last days, to add one of them again. */
  recent: Activity[]
  /** With the last weight. null if it is not known yet. */
  body: SavedBody | null
  onClose: () => void
  /** With the body if its weight has changed. */
  onSaved: (activity: Activity, newBody: SavedBody | null) => void
}

/** Adds sport, or changes it: which one, how hard and how long. */
export function ActivityDialog({ activity, recent, body, onClose, onSaved }: Props) {
  const t = useTexts()
  const units = useUnits()
  const kgPerUnit = units === 'us' ? KG_PER_POUND : 1
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => openDialog(dialog.current!), [])

  const title = activity ? t.changeActivity : t.addActivity
  const [sport, setSport] = useState<Sport | null>(activity?.kind ?? null)
  const [intensity, setIntensity] = useState<Intensity>(activity?.intensity ?? 'moderate')
  const [minutes, setMinutes] = useState(activity ? String(activity.minutes) : '')
  const [lastWeight] = useState(body ? String(oneDecimal(body.weight_kg / kgPerUnit)) : '')
  const [weight, setWeight] = useState(lastWeight)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  // Not converted from what is shown, because that is rounded.
  const kg = body && weight === lastWeight ? body.weight_kg : Number(weight) * kgPerUnit
  const kcal = sport ? burnedKcal(sport, intensity, Number(minutes), kg) : 0

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!sport) return setMessage(t.chooseSport)
    setBusy(true)
    try {
      // The calculator for the goal starts with it the next time.
      const newBody = kg === body?.weight_kg ? null : await setBody({ ...body, weight_kg: kg })
      const fields = { kind: sport, intensity, minutes: Number(minutes), kcal }
      onSaved(
        await (activity ? changeActivity({ ...activity, ...fields }) : addActivity(fields)),
        newBody,
      )
    } catch (reason) {
      setMessage((reason as Error).message)
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} aria-label={title} onClose={onClose}>
      <form onSubmit={save}>
        <h2>{title}</h2>
        <SportField
          sport={sport}
          onChange={(next) => {
            setSport(next)
            setMessage('')
          }}
          recent={activity ? [] : recent}
          onRepeat={(last) => {
            setSport(last.kind)
            setIntensity(last.intensity)
            setMinutes(String(last.minutes))
            setMessage('')
          }}
        />
        <div className="titled">
          <p aria-hidden="true">{t.intensity}</p>
          <Choice
            name={t.intensity}
            className="three"
            options={INTENSITIES}
            value={intensity}
            onChange={setIntensity}
          >
            {(option) => t.intensities[option]}
          </Choice>
        </div>
        <label className="input">
          {t.duration}
          <span>
            <NumberInput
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
            <NumberInput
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
            {activity ? t.save : t.add}
          </button>
        </div>
      </form>
    </dialog>
  )
}
