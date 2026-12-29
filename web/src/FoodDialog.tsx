import { type FormEvent, useEffect, useRef, useState } from 'react'
import {
  addToToday,
  ApiError,
  type BarcodeMatch,
  type Entry,
  fetchProducts,
  type Food,
  isComplete,
  lookUpBarcode,
  type Meal,
  MEALS,
  type Nutrition,
  type Product,
} from './api.ts'
import { BarcodeField } from './BarcodeField.tsx'
import { gramsAsFood } from './budget.ts'
import { apiText, useTexts } from './language.ts'
import { NumberField } from './NumberField.tsx'
import type { Texts } from './texts/en.ts'
import { foodUnit, fromGrams, toGrams, useUnits } from './units.ts'

const SOURCES = ['pantry', 'barcode', 'calories'] as const
type Source = (typeof SOURCES)[number]

/** A food with known values, from the pantry or from Open Food Facts. */
interface KnownFood {
  name: string
  per100g: Nutrition
}

/** The start for typing in a food that Open Food Facts does not have. */
const NOTHING_KNOWN: Pick<BarcodeMatch, 'name' | 'nutrition'> = {
  name: '',
  nutrition: { kcal: null, carbs_g: null, protein_g: null, fat_g: null },
}

function readFood(form: HTMLFormElement, t: Texts): KnownFood {
  const data = new FormData(form)
  const number = (name: string) => Number(data.get(name))
  return {
    name: String(data.get('name')).trim() || t.unnamedProduct,
    per100g: {
      kcal: number('kcal'),
      carbs_g: number('carbs_g'),
      protein_g: number('protein_g'),
      fat_g: number('fat_g'),
    },
  }
}

interface Props {
  /** Selected at the start. */
  meal: Meal
  onClose: () => void
  onSaved: (added: Entry[]) => void
}

/** Adds something that was eaten but not suggested. */
export function FoodDialog({ meal: firstMeal, onClose, onSaved }: Props) {
  const t = useTexts()
  const units = useUnits()
  const dialog = useRef<HTMLDialogElement>(null)
  const amount = useRef<HTMLInputElement>(null)

  const [meal, setMeal] = useState(firstMeal)
  const [source, setSource] = useState<Source>('pantry')
  const [products, setProducts] = useState<Product[]>([])
  const [food, setFood] = useState<KnownFood | null>(null)
  /** What is known about a food whose other values have to be typed in. */
  const [gaps, setGaps] = useState<typeof NOTHING_KNOWN | null>(null)
  // As typed in, so in ounces with US units.
  const [typed, setTyped] = useState('')
  const grams = toGrams(Number(typed), units)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    dialog.current!.showModal()
    fetchProducts().then(setProducts, (reason: Error) => setMessage(reason.message))
  }, [])

  function choose(next: KnownFood | null, packGrams: number | null) {
    setFood(next)
    setGaps(null)
    setTyped(packGrams ? String(fromGrams(packGrams, units)) : '')
    setMessage('')
  }

  function chooseProduct(id: string) {
    const product = products.find((one) => String(one.id) === id)
    if (!product) return choose(null, null)
    const { name, portions } = product
    choose({ name, per100g: product }, portions.kind === 'pack' ? portions.pack_g : null)
  }

  /** Runs one API call at a time and shows its error, if there is one. */
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try {
      await action()
    } catch (reason) {
      setMessage((reason as Error).message)
    }
    setBusy(false)
  }

  const lookUp = (code: string) =>
    run(async () => {
      choose(null, null)
      // The user's own values come first, they may have been corrected.
      const own = products.find(({ barcode }) => barcode && barcode === code.replace(/\D/g, ''))
      if (own) {
        chooseProduct(String(own.id))
      } else {
        const match = await lookUpBarcode(code).catch((reason) => {
          if (reason instanceof ApiError && reason.status === 404) return null
          throw reason
        })
        if (match && isComplete(match.nutrition)) {
          choose({ name: match.name || t.unnamedProduct, per100g: match.nutrition }, match.pack_g)
        } else {
          choose(null, match?.pack_g ?? null)
          setGaps(match ?? NOTHING_KNOWN)
          setMessage(
            match
              ? t.valuesMissing
              : t.productUnknown,
          )
          return
        }
      }
      amount.current!.focus()
    })

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    let eaten: Food
    if (source === 'calories') {
      const data = new FormData(event.currentTarget)
      eaten = {
        name: String(data.get('name')).trim() || t.somethingElse,
        amount: '',
        kcal: Number(data.get('kcal')),
        carbs_g: null,
        protein_g: null,
        fat_g: null,
      }
    } else if (food || gaps) {
      const { name, per100g } = food ?? readFood(event.currentTarget, t)
      eaten = gramsAsFood(name, per100g, grams)
    } else {
      setMessage(source === 'pantry' ? t.chooseProduct : t.scanFirst)
      return
    }
    run(async () => {
      onSaved(await addToToday(meal, [eaten]))
    })
  }

  return (
    <dialog ref={dialog} aria-label={t.addFood} onClose={onClose}>
      <form onSubmit={save}>
        <h2>{t.addFood}</h2>

        <fieldset>
          <legend>{t.meal}</legend>
          {MEALS.map((option) => (
            <label key={option}>
              <input
                type="radio"
                name="meal"
                checked={meal === option}
                onChange={() => setMeal(option)}
              />
              <span>{t.mealsShort[option]}</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="three">
          <legend>{t.from}</legend>
          {SOURCES.map((option) => (
            <label key={option}>
              <input
                type="radio"
                name="source"
                checked={source === option}
                onChange={() => {
                  setSource(option)
                  choose(null, null)
                }}
              />
              <span>{t[option]}</span>
            </label>
          ))}
        </fieldset>

        {source === 'pantry' && (
          <label className="input">
            {t.product}
            <span>
              <select defaultValue="" onChange={(event) => chooseProduct(event.target.value)}>
                <option value="">{t.choose}</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </span>
          </label>
        )}

        {source === 'barcode' && (
          <>
            <BarcodeField label={t.barcodeNumber} busy={busy} onLookUp={lookUp} />
            {food && <p className="name">{food.name}</p>}
            {gaps && (
              <>
                <label className="input">
                  {t.name}
                  <span>
                    <input
                      name="name"
                      maxLength={100}
                      autoComplete="off"
                      defaultValue={gaps.name.slice(0, 100)}
                    />
                  </span>
                </label>
                <div className="group" role="group" aria-label={t.per100g}>
                  <h3>{t.per100g}</h3>
                  <div className="columns four">
                    <NumberField label="kcal" name="kcal" value={gaps.nutrition.kcal} max={900} />
                    <NumberField label={t.carbs} name="carbs_g" value={gaps.nutrition.carbs_g} max={100} unit="g" />
                    <NumberField label={t.protein} name="protein_g" value={gaps.nutrition.protein_g} max={100} unit="g" />
                    <NumberField label={t.fat} name="fat_g" value={gaps.nutrition.fat_g} max={100} unit="g" />
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {source === 'calories' ? (
          <div className="columns two">
            <label className="input">
              {t.nameOptional}
              <span>
                <input name="name" maxLength={100} autoComplete="off" />
              </span>
            </label>
            <label className="input">
              {t.caloriesEaten}
              <span>
                <input type="number" inputMode="numeric" name="kcal" required min={1} max={5000} />
                kcal
              </span>
            </label>
          </div>
        ) : (
          <label className="input">
            {t.amount}
            <span>
              <input
                ref={amount}
                type="number"
                inputMode="decimal"
                step="any"
                required
                min={fromGrams(1, units)}
                max={fromGrams(2000, units)}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
              />
              {foodUnit(units)}
            </span>
          </label>
        )}

        <div className="actions">
          <p role="status">
            {apiText(message, t) ||
              (food &&
                grams > 0 &&
                `${Math.round(gramsAsFood(food.name, food.per100g, grams).kcal)} kcal`)}
          </p>
          <button type="button" className="button" onClick={() => dialog.current!.close()}>
            {t.cancel}
          </button>
          <button type="submit" className="button strong" disabled={busy}>
            {t.add}
          </button>
        </div>
      </form>
    </dialog>
  )
}
