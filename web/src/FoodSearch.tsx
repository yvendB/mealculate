import { useState } from 'react'
import { type BarcodeMatch, searchFoods } from './api.ts'
import { Icon } from './Icon.tsx'
import { useTexts } from './language.ts'

interface Props {
  busy: boolean
  /** Runs an API call and shows its error, if there is one. */
  run: (action: () => Promise<void>) => void
  onSearch?: () => void
  onChoose: (food: BarcodeMatch) => void
}

/** Finds food in Open Food Facts by its name or brand. It only searches when asked
    to, because the API allows few searches a minute. */
export function FoodSearch({ busy, run, onSearch, onChoose }: Props) {
  const t = useTexts()
  const [text, setText] = useState('')
  const [found, setFound] = useState<BarcodeMatch[] | null>(null)
  const [searching, setSearching] = useState(false)
  const ready = text.trim().length > 1 && !busy

  function search() {
    onSearch?.()
    setFound(null)
    setSearching(true)
    run(async () => {
      try {
        setFound(await searchFoods(text.trim()))
      } finally {
        setSearching(false)
      }
    })
  }

  return (
    <div className="group">
      <div className="barcode">
        <label className="input">
          {t.nameOrBrand}
          <span>
            <Icon path="M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 0 1 0-13zM15.5 15.5L20 20" />
            <input
              type="search"
              name="search"
              enterKeyHint="search"
              autoComplete="off"
              maxLength={100}
              placeholder="Skyr Exquisa"
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                // Not for saving the form.
                event.preventDefault()
                if (ready) search()
              }}
            />
          </span>
        </label>
        <button type="button" className="button" disabled={!ready} onClick={search}>
          {t.search}
        </button>
      </div>
      <p className="hint" role="status">
        {searching ? t.searching : found?.length === 0 && t.nothingFound}
      </p>
      {found && found.length > 0 && (
        <ul className="sports found" aria-label={t.results}>
          {found.map((food, index) => (
            <li key={index}>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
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
      )}
    </div>
  )
}
