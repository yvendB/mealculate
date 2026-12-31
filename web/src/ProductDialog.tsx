import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import {
  addProduct,
  type BarcodeMatch,
  CATEGORIES,
  type Category,
  changeProduct,
  deleteProduct,
  isComplete,
  lookUpBarcode,
  MEALS,
  type Meal,
  type Portions,
  type Product,
  type ProductInput,
} from './api.ts'
import { BarcodeField } from './BarcodeField.tsx'
import { FoodSearch } from './FoodSearch.tsx'
import { apiText, useTexts } from './language.ts'
import { NumberField } from './NumberField.tsx'
import { openDialog } from './openDialog.ts'
import { Section } from './Section.tsx'
import { useUnits } from './units.ts'
import { WeightField } from './WeightField.tsx'

const HALF_OUNCE_G = 14.2

interface Props {
  /** null adds a new product. */
  product: Product | null
  /** Where a new product goes if nothing else is known about it. */
  category?: Category
  /** Starts with the camera. */
  scan?: boolean
  onClose: () => void
  /** Gets the product, unless it was deleted. */
  onSaved: (product?: Product) => void
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="group" role="group" aria-label={title}>
      <h3>{title}</h3>
      {children}
    </div>
  )
}

/** The names in the form are the names in the API. */
function readForm(form: HTMLFormElement, inStock: boolean): ProductInput {
  const data = new FormData(form)
  const text = (name: string) => String(data.get(name) ?? '')
  const number = (name: string) => Number(data.get(name))

  const portions: Portions =
    text('kind') === 'pack'
      ? {
          kind: 'pack',
          pack_g: number('pack_g'),
          unit: text('unit'),
          fraction: number('fraction'),
          max_packs: number('max_packs'),
          open_g: number('open_g'),
        }
      : {
          kind: 'mass',
          step_g: number('step_g'),
          min_g: number('min_g'),
          max_g: number('max_g'),
          piece_g: number('piece_g') || null,
        }

  return {
    name: text('name'),
    barcode: text('barcode') || null,
    in_stock: inStock,
    kcal: number('kcal'),
    carbs_g: number('carbs_g'),
    protein_g: number('protein_g'),
    fat_g: number('fat_g'),
    portions,
    meals: data.getAll('meals') as Meal[],
    category: (text('category') as Category) || null,
  }
}

export function ProductDialog({ product, category: suggested, scan, onClose, onSaved }: Props) {
  const t = useTexts()
  const units = useUnits()
  const dialog = useRef<HTMLDialogElement>(null)

  const [kind, setKind] = useState<Portions['kind']>(product?.portions.kind ?? 'mass')
  const [found, setFound] = useState<BarcodeMatch | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    openDialog(dialog.current!)
    // Only now, because the dialog that is opened last is on top.
    if (scan) dialog.current!.querySelector<HTMLButtonElement>('.scan')!.click()
  }, [scan])

  // After a look-up, continue with the first thing that is still missing.
  useEffect(() => {
    if (found) dialog.current!.querySelector<HTMLInputElement>('.fields input:invalid')?.focus()
  }, [found])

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

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = readForm(event.currentTarget, product?.in_stock ?? true)
    if (input.meals.length === 0) {
      setMessage(t.chooseMeal)
      return
    }
    run(async () => {
      onSaved(await (product ? changeProduct(product.id, input) : addProduct(input)))
    })
  }

  const lookUp = (code: string) =>
    run(async () => {
      setFound(null)
      fillIn(await lookUpBarcode(code))
    })

  function fillIn(match: BarcodeMatch) {
    dialog.current!.querySelector<HTMLInputElement>('[name=barcode]')!.value = match.barcode ?? ''
    setFound(match)
    setMessage(isComplete(match.nutrition) ? t.foundIt : t.valuesMissing)
  }

  const values = product ?? found?.nutrition
  const pack = product?.portions.kind === 'pack' ? product.portions : null
  const mass = product?.portions.kind === 'mass' ? product.portions : null

  return (
    <dialog ref={dialog} aria-label={product ? t.changeProduct : t.addProduct} onClose={onClose}>
      <form onSubmit={save}>
        <h2>{product ? t.changeProduct : t.addProduct}</h2>

        {!product && <FoodSearch busy={busy} onType={() => setFound(null)} onChoose={fillIn} />}

        <BarcodeField
          label={t.barcodeOptional}
          value={product?.barcode}
          busy={busy}
          onLookUp={product ? undefined : lookUp}
        />

        {/* A new key makes React build these fields again, with the values that
            were looked up. */}
        <div className="fields" key={found?.barcode}>
          <label className="input">
            {t.name}
            <span>
              <input
                name="name"
                required
                maxLength={100}
                autoComplete="off"
                defaultValue={product?.name ?? found?.name.slice(0, 100)}
              />
            </span>
          </label>

          <label className="input">
            {t.category}
            <span>
              <select name="category" defaultValue={product?.category ?? found?.category ?? suggested ?? ''}>
                <option value="">{t.automatic}</option>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {t.categories[category]}
                  </option>
                ))}
              </select>
            </span>
          </label>

          <Group title={t.per100g}>
            <div className="columns four">
              <NumberField label="kcal" name="kcal" value={values?.kcal} max={900} />
              <NumberField label={t.carbs} name="carbs_g" value={values?.carbs_g} max={100} unit="g" />
              <NumberField label={t.protein} name="protein_g" value={values?.protein_g} max={100} unit="g" />
              <NumberField label={t.fat} name="fat_g" value={values?.fat_g} max={100} unit="g" />
            </div>
          </Group>

          <Section title={t.amountsToSuggest} open={!product}>
            <fieldset className="two">
              <legend>{t.measured}</legend>
              {(['mass', 'pack'] as const).map((option) => (
                <label key={option}>
                  <input
                    type="radio"
                    name="kind"
                    value={option}
                    checked={kind === option}
                    onChange={() => setKind(option)}
                  />
                  <span>{option === 'pack' ? t.inPacks : units === 'us' ? t.inOunces : t.inGrams}</span>
                </label>
              ))}
            </fieldset>

            {kind === 'mass' ? (
              <>
                <div className="columns three">
                  <WeightField label={t.smallest} name="min_g" value={mass?.min_g} min={1} max={5000} />
                  <WeightField label={t.largest} name="max_g" value={mass?.max_g} min={1} max={5000} />
                  <WeightField label={t.inStepsOf} name="step_g" value={mass?.step_g ?? (units === 'us' ? HALF_OUNCE_G : 10)} min={1} max={1000} />
                </div>
                <WeightField label={t.oneWeighs} name="piece_g" value={mass?.piece_g} min={1} max={5000} optional />
              </>
            ) : (
              <div className="columns two">
                <label className="input">
                  {t.called}
                  <span>
                    <input name="unit" required maxLength={100} defaultValue={pack?.unit ?? t.pack} />
                  </span>
                </label>
                <WeightField label={t.oneWeighs} name="pack_g" value={pack?.pack_g ?? found?.pack_g} min={1} max={5000} />
                <label className="input">
                  {t.canBeSplit}
                  <span>
                    <select name="fraction" defaultValue={pack?.fraction ?? 1}>
                      <option value={1}>{t.wholeOnly}</option>
                      <option value={0.5}>{t.halves}</option>
                      <option value={0.25}>{t.quarters}</option>
                    </select>
                  </span>
                </label>
                <NumberField label={t.atMostPerMeal} name="max_packs" value={pack?.max_packs ?? 1} min={0.25} max={10} />
                <WeightField label={t.alreadyOpen} name="open_g" value={pack?.open_g ?? 0} max={5000} />
              </div>
            )}
          </Section>
        </div>

        <Section title={t.goodFor} open={!product}>
          <fieldset>
            <legend>{t.mealsPage}</legend>
            {MEALS.map((meal) => (
              <label key={meal}>
                <input
                  type="checkbox"
                  name="meals"
                  value={meal}
                  defaultChecked={product ? product.meals.includes(meal) : meal === 'lunch' || meal === 'dinner'}
                />
                <span>{t.mealsShort[meal]}</span>
              </label>
            ))}
          </fieldset>
        </Section>

        <div className="actions">
          <p role="status">{apiText(message, t)}</p>
          {product && (
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => {
                if (!confirming) return setConfirming(true)
                run(async () => {
                  await deleteProduct(product.id)
                  onSaved()
                })
              }}
            >
              {confirming ? t.deleteForGood : t.delete}
            </button>
          )}
          <button type="button" className="button" onClick={() => dialog.current!.close()}>
            {t.cancel}
          </button>
          <button type="submit" className="button strong" disabled={busy}>
            {t.save}
          </button>
        </div>
      </form>
    </dialog>
  )
}
