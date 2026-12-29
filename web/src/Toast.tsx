import { Icon } from './Icon.tsx'

interface Props {
  text: string
  onUndo: () => void
}

/** Says at the bottom of the screen what has just happened, and can undo it. */
export function Toast({ text, onUndo }: Props) {
  return (
    <div className="toast" role="status">
      <Icon path="M5 12.5l4.5 4.5L19 7.5" />
      <span>{text}</span>
      <button type="button" className="undo" onClick={onUndo}>
        Undo
      </button>
    </div>
  )
}
