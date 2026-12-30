import { useEffect, useRef } from 'react'
import { ACTIVITIES, type DailyLife } from './calories.ts'
import { useTexts } from './language.ts'

/** Explains the choices for the daily life. Opens on top of the goal. */
export function ExamplesDialog({ onClose }: { onClose: () => void }) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current!.showModal(), [])

  return (
    <dialog
      ref={dialog}
      className="filter"
      aria-label={t.activity}
      onClose={(event) => {
        // React passes it on to the dialog around this one, which would close too.
        event.stopPropagation()
        onClose()
      }}
    >
      <h2>{t.activity}</h2>
      <ul className="examples">
        {(Object.keys(ACTIVITIES) as DailyLife[]).map((name) => (
          <li key={name}>
            <strong>{t.activities[name]}</strong> {t.activityExamples[name]}
          </li>
        ))}
      </ul>
      <div className="actions">
        <button type="button" className="button strong" onClick={() => dialog.current!.close()}>
          {t.close}
        </button>
      </div>
    </dialog>
  )
}
