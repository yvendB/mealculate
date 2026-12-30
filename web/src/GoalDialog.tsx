import { useEffect, useRef } from 'react'
import type { Goal, SavedBody } from './api.ts'
import { GoalForm } from './GoalForm.tsx'
import { useTexts } from './language.ts'
import { openDialog } from './openDialog.ts'

interface Props {
  goal: Goal | null
  body: SavedBody | null
  onClose: () => void
  onSaved: () => void
}

export function GoalDialog({ goal, body, onClose, onSaved }: Props) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => openDialog(dialog.current!), [])

  return (
    <dialog ref={dialog} aria-label={t.dailyGoal} onClose={onClose}>
      <GoalForm
        goal={goal}
        body={body}
        submitText={t.save}
        cancelText={t.cancel}
        onCancel={() => dialog.current!.close()}
        onSaved={onSaved}
      />
    </dialog>
  )
}
