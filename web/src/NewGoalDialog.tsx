import { useEffect, useRef, useState } from 'react'
import { type Goal, setGoalFromTomorrow } from './api.ts'
import { withKcal } from './budget.ts'
import { type Body, dailyCalories, warning } from './calories.ts'
import { Icon } from './Icon.tsx'
import { apiText, numberText, useTexts } from './language.ts'
import { openDialog } from './openDialog.ts'
import { KG_PER_POUND, oneDecimal, useUnits } from './units.ts'

interface Props {
  goal: Goal
  /** With the new weight. */
  body: Body
  /** After any answer. */
  onClose: () => void
}

/** Asks whether the goal should follow a new weight. */
export function NewGoalDialog({ goal, body, onClose }: Props) {
  const t = useTexts()
  const units = useUnits()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => openDialog(dialog.current!), [])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const kcal = dailyCalories(body)
  const problem = warning(body, units, t)
  const weight =
    units === 'us'
      ? `${numberText(oneDecimal(body.weight_kg / KG_PER_POUND), t)} lb`
      : `${numberText(oneDecimal(body.weight_kg), t)} kg`

  async function adjust() {
    setBusy(true)
    try {
      await setGoalFromTomorrow(withKcal(goal, kcal))
      dialog.current!.close()
    } catch (reason) {
      setMessage((reason as Error).message)
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="filter" aria-label={t.adjustGoal} onClose={onClose}>
      <h2>{t.adjustGoal}</h2>
      <p>{t.adjustGoalHelp(weight, kcal, Math.round(goal.kcal))}</p>
      <div className="actions">
        {problem && (
          <p className="warning-box">
            <Icon path="M12 4L2.5 20h19L12 4zM12 10v4M12 17v.01" />
            {problem}
          </p>
        )}
        <p role="status">{apiText(message, t)}</p>
        <button type="button" className="button" onClick={() => dialog.current!.close()}>
          {t.keepGoal}
        </button>
        <button type="button" className="button strong" disabled={busy} onClick={adjust}>
          {t.fromTomorrow}
        </button>
      </div>
    </dialog>
  )
}
