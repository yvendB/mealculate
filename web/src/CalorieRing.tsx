import { type ReactNode, useState, type CSSProperties, type PointerEvent } from 'react'

const STEP_KCAL = 10

/** Which kcal value the ring shows at the point where the finger is. */
function kcalAt(event: PointerEvent<HTMLElement>, full: number): number {
  const box = event.currentTarget.getBoundingClientRect()
  const x = event.clientX - (box.left + box.width / 2)
  const y = event.clientY - (box.top + box.height / 2)
  // atan2 with these arguments is 0 at the top and grows clockwise.
  const turn = Math.atan2(x, -y) / (2 * Math.PI)
  const kcal = (turn < 0 ? turn + 1 : turn) * full
  return Math.round(kcal / STEP_KCAL) * STEP_KCAL
}

interface Props {
  label: string
  /** Below the number. */
  unit: string
  /** What was eaten of the day's goal, below the unit. */
  progress?: string
  /** One full turn of the ring in kcal. More than this can still be typed in. */
  full: number
  value: string
  /** Left for the whole day, shown as a paler part of the ring. */
  left?: number
  /** Shown in the middle instead of the number. */
  result?: ReactNode
  className?: string
  onChange: (value: string) => void
}

export function CalorieRing(props: Props) {
  const { label, unit, progress, full, value, left = 0, result, className = '', onChange } = props
  const [dragging, setDragging] = useState(false)
  const kcal = Math.min(Math.max(Number(value), 0), full)

  function show(next: number) {
    onChange(next === 0 ? '' : String(next))
  }

  function handleDown(event: PointerEvent<HTMLElement>) {
    // Only the ring itself turns. The middle belongs to the number field.
    if (event.target !== event.currentTarget) return
    // Keeps sending us the moves even when the finger leaves the ring.
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
    show(kcalAt(event, full))
  }

  function handleMove(event: PointerEvent<HTMLElement>) {
    if (!dragging) return
    const next = kcalAt(event, full)
    // Crossing the top would jump between empty and full, so stop there.
    if (Math.abs(next - kcal) > full / 2) {
      show(kcal > full / 2 ? full : 0)
    } else {
      show(next)
    }
  }

  return (
    <div
      className={`ring ${className} ${dragging ? 'dragging' : ''}`}
      style={{ '--fill': kcal / full, '--left': Math.min(left / full, 1) } as CSSProperties}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
    >
      {result ?? (
        <label>
          <span>{label}</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={5000}
            placeholder="0"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          <span>{unit}</span>
          {progress && <span className="of-goal">{progress}</span>}
        </label>
      )}
    </div>
  )
}
