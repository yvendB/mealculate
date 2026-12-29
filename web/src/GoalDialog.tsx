import { useEffect, useRef } from 'react'
import type { Goal } from './api.ts'
import { GoalForm } from './GoalForm.tsx'
import { useTexts } from './language.ts'

interface Props {
  goal: Goal | null
  onClose: () => void
  onSaved: () => void
}

export function GoalDialog({ goal, onClose, onSaved }: Props) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current!.showModal(), [])

  return (
    <dialog ref={dialog} aria-label={t.dailyGoal} onClose={onClose}>
      <GoalForm
        goal={goal}
        submitText={t.save}
        cancelText={t.cancel}
        onCancel={() => dialog.current!.close()}
        onSaved={onSaved}
      />
    </dialog>
  )
}
