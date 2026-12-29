import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import {
  addProduct,
  type BarcodeMatch,
  changeProduct,
  deleteProduct,
  lookUpBarcode,
  MEALS,
  type Meal,
  type Portions,
  type Product,
  type ProductInput,
} from './api.ts'

interface Props {
  /** null adds a new product. */
  product: Product | null
  onClose: () => void
  onSaved: () => void
}

function NumberField(props: {
  label: string
  name: string
  value?: number | null
  unit?: string
  min?: number
  max: number
}) {
  return (
    <label className="input">
      {props.label}
      <span>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          required
          name={props.name}
          min={props.min ?? 0}
          max={props.max}
          defaultValue={props.value ?? ''}
        />
        {props.unit}
      </span>
    </label>
  )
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
  }
}

export function ProductDialog({ product, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const barcode = useRef<HTMLInputElement>(null)

  const [kind, setKind] = useState<Portions['kind']>(product?.portions.kind ?? 'mass')
  const [found, setFound] = useState<BarcodeMatch | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => dialog.current!.showModal(), [])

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
      setMessage('Choose at least one meal.')
      return
    }
    run(async () => {
      await (product ? changeProduct(product.id, input) : addProduct(input))
      onSaved()
    })
  }

  const lookUp = () =>
    run(async () => {
      const match = await lookUpBarcode(barcode.current!.value)
      setFound(match)
      setMessage(
        match.nutrition
          ? 'Found it. Check the values against the packet.'
          : 'Found it, but without all nutrition values. Copy them from the packet.',
      )
    })

  const values = product ?? found?.nutrition
  const pack = product?.portions.kind === 'pack' ? product.portions : null
  const mass = product?.portions.kind === 'mass' ? product.portions : null

  return (
    <dialog ref={dialog} aria-label={product ? 'Change product' : 'Add product'} onClose={onClose}>
      <form onSubmit={save}>
        <h2>{product ? 'Change product' : 'Add product'}</h2>

        <div className="barcode">
          <label className="input">
            Barcode (optional)
            <span>
              <input
                ref={barcode}
                name="barcode"
                inputMode="numeric"
                autoComplete="off"
                defaultValue={product?.barcode ?? ''}
              />
            </span>
          </label>
          {!product && (
            <button type="button" className="button" disabled={busy} onClick={lookUp}>
              Look up
            </button>
          )}
        </div>

        {/* A new key makes React build these fields again, with the values that
            were looked up. */}
        <div className="fields" key={found?.barcode}>
          <label className="input">
            Name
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

          <Group title="Per 100 g">
            <div className="columns four">
              <NumberField label="kcal" name="kcal" value={values?.kcal} max={900} />
              <NumberField label="Carbs" name="carbs_g" value={values?.carbs_g} max={100} unit="g" />
              <NumberField label="Protein" name="protein_g" value={values?.protein_g} max={100} unit="g" />
              <NumberField label="Fat" name="fat_g" value={values?.fat_g} max={100} unit="g" />
            </div>
          </Group>

          <Group title="Amounts to suggest">
            <fieldset className="two">
              <legend>Measured</legend>
              {(['mass', 'pack'] as const).map((option) => (
                <label key={option}>
                  <input
                    type="radio"
                    name="kind"
                    value={option}
                    checked={kind === option}
                    onChange={() => setKind(option)}
                  />
                  <span>{option === 'mass' ? 'In grams' : 'In packs or pieces'}</span>
                </label>
              ))}
            </fieldset>

            {kind === 'mass' ? (
              <div className="columns three">
                <NumberField label="From" name="min_g" value={mass?.min_g} min={1} max={5000} unit="g" />
                <NumberField label="To" name="max_g" value={mass?.max_g} min={1} max={5000} unit="g" />
                <NumberField label="In steps of" name="step_g" value={mass?.step_g ?? 10} min={1} max={1000} unit="g" />
              </div>
            ) : (
              <div className="columns two">
                <label className="input">
                  Called
                  <span>
                    <input name="unit" required maxLength={100} defaultValue={pack?.unit ?? 'pack'} />
                  </span>
                </label>
                <NumberField label="One weighs" name="pack_g" value={pack?.pack_g ?? found?.pack_g} min={1} max={5000} unit="g" />
                <label className="input">
                  Can be split
                  <span>
                    <select name="fraction" defaultValue={pack?.fraction ?? 1}>
                      <option value={1}>No, whole only</option>
                      <option value={0.5}>Into halves</option>
                      <option value={0.25}>Into quarters</option>
                    </select>
                  </span>
                </label>
                <NumberField label="At most per meal" name="max_packs" value={pack?.max_packs ?? 1} min={0.25} max={10} />
                <NumberField label="Already open" name="open_g" value={pack?.open_g ?? 0} max={5000} unit="g" />
              </div>
            )}
          </Group>
        </div>

        <Group title="Good for">
          <fieldset>
            <legend>Meals</legend>
            {MEALS.map((meal) => (
              <label key={meal}>
                <input
                  type="checkbox"
                  name="meals"
                  value={meal}
                  defaultChecked={product ? product.meals.includes(meal) : meal === 'lunch' || meal === 'dinner'}
                />
                <span>{meal}</span>
              </label>
            ))}
          </fieldset>
        </Group>

        <div className="actions">
          <p role="status">{message}</p>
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
              {confirming ? 'Delete for good?' : 'Delete'}
            </button>
          )}
          <button type="button" className="button" onClick={() => dialog.current!.close()}>
            Cancel
          </button>
          <button type="submit" className="button strong" disabled={busy}>
            Save
          </button>
        </div>
      </form>
    </dialog>
  )
}
