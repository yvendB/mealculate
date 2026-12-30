import { useEffect, useState } from 'react'
import { type BarcodeMatch, searchFoods, searchFoodsWorldwide } from './api.ts'
import { Icon } from './Icon.tsx'
import { MAGNIFIER } from './icons.ts'
import { apiText, useTexts } from './language.ts'

/** How long to wait for the next key before searching. */
const PAUSE_MS = 200

interface Props {
  busy: boolean
  /** A food chosen before does not count any more. */
  onType: () => void
  onChoose: (food: BarcodeMatch) => void
}

/** Finds food by its name or brand. The foods sold in Germany are found while typing.
    All others only when asked for, because few of those searches are allowed a minute. */
export function FoodSearch({ busy, onType, onChoose }: Props) {
  const t = useTexts()
  const [text, setText] = useState('')
  /** How often the search in all countries was started for this text. */
  const [worldwide, setWorldwide] = useState(0)
  const [found, setFound] = useState<BarcodeMatch[] | null>(null)
  const [message, setMessage] = useState('')
  const [open, setOpen] = useState(false)
  const query = text.trim()
  const ready = query.length > 1

  useEffect(() => {
    if (!open || !ready) return
    // An answer that comes after the next key is too late.
    let late = false
    const timer = setTimeout(
      () =>
        (worldwide ? searchFoodsWorldwide : searchFoods)(query).then(
          (foods) => {
            if (late) return
            setFound(foods)
            setMessage('')
          },
          (reason: Error) => {
            if (late) return
            setFound([])
            setMessage(reason.message)
          },
        ),
      worldwide ? 0 : PAUSE_MS,
    )
    return () => {
      late = true
      clearTimeout(timer)
    }
  }, [open, ready, query, worldwide])

  function searchWorldwide() {
    setFound(null)
    setMessage('')
    setWorldwide(worldwide + 1)
  }

  return (
    <div className="group">
      <label className="input">
        {t.nameOrBrand}
        <span>
          <Icon path={MAGNIFIER} />
          <input
            type="search"
            name="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={100}
            placeholder="Skyr Exquisa"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setWorldwide(0)
              setOpen(true)
              onType()
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              // Not for saving the form.
              event.preventDefault()
              if (open && ready && !worldwide && found?.length === 0) searchWorldwide()
              // Puts the keyboard of a phone away, so the list can be seen.
              else event.currentTarget.blur()
            }}
          />
        </span>
      </label>
      {/* A new key scrolls back to the top. */}
      {open && ready && (
        <div className="sports" key={`${query} ${worldwide}`}>
          <p className="hint" role="status">
            {apiText(message, t) ||
              (found ? found.length === 0 && t.nothingFound : worldwide > 0 && t.searching)}
          </p>
          <ul aria-label={t.results}>
            {found?.map((food, index) => (
              <li key={index}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setOpen(false)
                    setFound(null)
                    onChoose(food)
                  }}
                >
                  {food.name}{' '}
                  <small>
                    {food.nutrition.kcal === null
                      ? t.noCalories
                      : `${Math.round(food.nutrition.kcal)} kcal / 100 g`}
                  </small>
                </button>
              </li>
            ))}
          </ul>
          {found && (!worldwide || message) && (
            <button type="button" onClick={searchWorldwide}>
              <Icon path={MAGNIFIER} /> {t.searchWorldwide}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
