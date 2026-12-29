import { useState, type CSSProperties, type PointerEvent } from 'react'

/** One full turn of the ring. More than this can still be typed in. */
const FULL_TURN_KCAL = 1500
const STEP_KCAL = 10

/** Which kcal value the ring shows at the point where the finger is. */
function kcalAt(event: PointerEvent<HTMLElement>): number {
  const box = event.currentTarget.getBoundingClientRect()
  const x = event.clientX - (box.left + box.width / 2)
  const y = event.clientY - (box.top + box.height / 2)
  // atan2 with these arguments is 0 at the top and grows clockwise.
  const turn = Math.atan2(x, -y) / (2 * Math.PI)
  const kcal = (turn < 0 ? turn + 1 : turn) * FULL_TURN_KCAL
  return Math.round(kcal / STEP_KCAL) * STEP_KCAL
}

interface Props {
  value: string
  onChange: (value: string) => void
}

export function CalorieRing({ value, onChange }: Props) {
  const [dragging, setDragging] = useState(false)
  const kcal = Math.min(Math.max(Number(value), 0), FULL_TURN_KCAL)

  function show(next: number) {
    onChange(next === 0 ? '' : String(next))
  }

  function handleDown(event: PointerEvent<HTMLElement>) {
    // Only the ring itself turns. The middle belongs to the number field.
    if (event.target !== event.currentTarget) return
    // Keeps sending us the moves even when the finger leaves the ring.
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
    show(kcalAt(event))
  }

  function handleMove(event: PointerEvent<HTMLElement>) {
    if (!dragging) return
    const next = kcalAt(event)
    // Crossing the top would jump between empty and full, so stop there.
    if (Math.abs(next - kcal) > FULL_TURN_KCAL / 2) {
      show(kcal > FULL_TURN_KCAL / 2 ? FULL_TURN_KCAL : 0)
    } else {
      show(next)
    }
  }

  return (
    <div
      className={dragging ? 'ring dragging' : 'ring'}
      style={{ '--fill': kcal / FULL_TURN_KCAL } as CSSProperties}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
    >
      <label>
        <span>Calories left</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={5000}
          placeholder="0"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <span>kcal</span>
      </label>
    </div>
  )
}
