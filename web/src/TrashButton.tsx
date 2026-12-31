import { type CSSProperties, useState } from 'react'
import { Icon } from './Icon.tsx'
import { useTexts } from './language.ts'

interface Props {
  /** What is removed, for screen readers. */
  name: string
  confirming: boolean
  disabled: boolean
  /** The first tap, which only asks. */
  onAsk: () => void
  /** The second tap. Gets the row in the list. */
  onRemove: (row: HTMLElement) => void
}

/** A bin at the end of a row that turns into a question. Has to be the last thing in it. */
export function TrashButton({ name, confirming, disabled, onAsk, onRemove }: Props) {
  const t = useTexts()
  // How wide the button has to be for its question. CSS cannot animate to `auto`.
  const [asking, setAsking] = useState(0)

  return (
    <button
      type="button"
      className={confirming ? 'trash confirming' : 'trash'}
      aria-label={(confirming ? t.reallyRemove : t.remove)(name)}
      disabled={disabled}
      style={{ '--asking': `${asking}px` } as CSSProperties}
      onClick={({ currentTarget: button }) => {
        if (confirming) return onRemove(button.closest('li')!)
        setAsking(button.querySelector('span')!.offsetWidth)
        onAsk()
      }}
    >
      {/* Both are always there, so that one can fade into the other. */}
      <Icon path="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
      <span>{t.removeShort}</span>
    </button>
  )
}
