import { useTexts } from './language.ts'
import { TrashButton } from './TrashButton.tsx'
import { useConfirming } from './useRemoving.ts'

interface Props {
  count: number
  /** Whether the button switches the products on or off. */
  on: boolean
  onSwitch: () => void
  onRemove: () => void
}

/** At the bottom of the screen: what can be done with the selected products. */
export function SelectionBar({ count, on, onSwitch, onRemove }: Props) {
  const t = useTexts()
  const [confirming, setConfirming] = useConfirming<number>()

  return (
    <div className="selection" role="group" aria-label={t.selected(count)}>
      <span role="status">{t.selected(count)}</span>
      <button type="button" className="button" onClick={onSwitch}>
        {on ? t.switchOn : t.switchOff}
      </button>
      <TrashButton
        name={t.foods(count)}
        // With another selection it has to ask again.
        confirming={confirming === count}
        disabled={false}
        onAsk={() => setConfirming(count)}
        onRemove={onRemove}
      />
    </div>
  )
}
