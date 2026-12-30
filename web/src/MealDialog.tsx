import { type ReactNode, useEffect, useRef } from 'react'
import type { Entry, Meal } from './api.ts'
import { total } from './budget.ts'
import { Icon } from './Icon.tsx'
import { apiText, useTexts } from './language.ts'
import { MealContent } from './MealContent.tsx'
import { openDialog } from './openDialog.ts'

interface Props {
  meal: Meal
  entries: Entry[]
  error: string
  busy: boolean
  /** In here, because nothing outside of an open dialog can be tapped. */
  toast: ReactNode
  onRemove: (entry: Entry) => void
  onClose: () => void
}

/** An eaten meal, looking like the suggestion it may have been. */
export function MealDialog({ meal, entries, error, busy, toast, onRemove, onClose }: Props) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => openDialog(dialog.current!), [])

  return (
    <dialog ref={dialog} className="meal" aria-label={t.meals[meal]} onClose={onClose}>
      <h2>{t.meals[meal]}</h2>
      <article className="card selected">
        <MealContent
          total={total(entries)}
          incomplete={entries.some(
            ({ carbs_g, protein_g, fat_g }) =>
              carbs_g === null || protein_g === null || fat_g === null,
          )}
          items={entries.map((entry) => ({
            id: entry.id,
            name: entry.name,
            amount: entry.amount || `${Math.round(entry.kcal)} kcal`,
            kcal: entry.kcal,
            action: (
              <button
                type="button"
                className="remove"
                aria-label={t.remove(entry.name)}
                disabled={busy}
                onClick={() => onRemove(entry)}
              >
                <Icon path="M7 7l10 10M17 7L7 17" />
              </button>
            ),
          }))}
        />
      </article>
      <div className="actions">
        <p role="status">{apiText(error, t)}</p>
        <button type="button" className="button strong" onClick={() => dialog.current!.close()}>
          {t.close}
        </button>
      </div>
      {toast}
    </dialog>
  )
}
