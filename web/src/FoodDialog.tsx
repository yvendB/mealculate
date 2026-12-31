import { type FormEvent, useEffect, useRef, useState } from 'react'
import {
  addProduct,
  addToToday,
  ApiError,
  type BarcodeMatch,
  changeProduct,
  type Entry,
  fetchProducts,
  fetchSavedMeals,
  isComplete,
  lookUpBarcode,
  type Meal,
  MEALS,
  type MeasuredFood,
  type Nutrition,
  type Pack,
  type Portions,
  type Product,
  type SavedMeal,
  saveMeal,
} from './api.ts'
import { BarcodeField } from './BarcodeField.tsx'
import { FoodSearch } from './FoodSearch.tsx'
import { gramsAsFood, total } from './budget.ts'
import { Icon } from './Icon.tsx'
import { APPLE_AND_PENCIL, BARCODE, BOOKMARK, FRIDGE, MAGNIFIER } from './icons.ts'
import { apiText, packUnit, useTexts } from './language.ts'
import { NumberField } from './NumberField.tsx'
import { NumberInput } from './NumberInput.tsx'
import { openDialog } from './openDialog.ts'
import { piecesAsFood } from './portions.ts'
import { SavedMeals } from './SavedMeals.tsx'
import { Section } from './Section.tsx'
import type { Texts } from './texts/en.ts'
import { amountText, foodUnit, fromGrams, toGrams, useUnits } from './units.ts'

/** Where a food comes from, with the icon for it. */
const SOURCES = {
  pantry: FRIDGE,
  search: MAGNIFIER,
  barcode: BARCODE,
  calories: APPLE_AND_PENCIL,
  saved: BOOKMARK,
}
type Source = keyof typeof SOURCES

/** The most that can be added at once, and the most grams of one food. */
const MAX_FOODS = 20
const MAX_GRAMS = 2000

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

/** How the pantry should suggest a food, going by how it was just tracked. */
function portionsFor(grams: number, pieces: number | null): Portions {
  if (pieces !== null) {
    return {
      kind: 'pack',
      pack_g: Math.round((grams / pieces) * 10) / 10,
      unit: 'piece',
      fraction: 1,
      max_packs: Math.min(10, Math.max(1, Math.ceil(pieces))),
      open_g: 0,
    }
  }
  // The API allows 100 steps.
  const step_g = grams > 1000 ? 20 : 10
  return { kind: 'mass', step_g, min_g: 20, max_g: Math.max(200, Math.ceil(grams / step_g) * step_g) }
}

/** What a meal is called if the user does not name it. */
const joinedNames = (foods: { name: string }[]) =>
  foods
    .map(({ name }) => name)
    .join(' + ')
    .slice(0, 100)
    .trim()

interface Props {
  /** Selected at the start. */
  meal: Meal
  onClose: () => void
  /** The saved meals are not the same any more. */
  onMealsChanged?: () => void
  onSaved: (added: Entry[]) => void
}

/** Adds something that was eaten but not suggested. */
export function FoodDialog({ meal: firstMeal, onClose, onMealsChanged, onSaved }: Props) {
  const t = useTexts()
  const units = useUnits()
  const dialog = useRef<HTMLDialogElement>(null)
  const amount = useRef<HTMLInputElement>(null)

  const [meal, setMeal] = useState(firstMeal)
  const [source, setSource] = useState<Source>('pantry')
  const [products, setProducts] = useState<Product[]>([])
  /** Set if the food is from the pantry. */
  const [product, setProduct] = useState<Product | null>(null)
  /** The barcode of a food that is not in the pantry ('' without one), and whether
      it should be. */
  const [newCode, setNewCode] = useState<string | null>(null)
  const [keep, setKeep] = useState(false)
  const [food, setFood] = useState<KnownFood | null>(null)
  /** What is known about a food whose other values have to be typed in. */
  const [gaps, setGaps] = useState<typeof NOTHING_KNOWN | null>(null)
  /** The amount as typed in: a weight (in ounces with US units), or a number of pieces. */
  const [typed, setTyped] = useState('')
  const [measure, setMeasure] = useState<'weight' | 'pieces'>('weight')
  /** Set if the pantry knows what one piece weighs. */
  const [counted, setCounted] = useState<Pack | null>(null)
  /** What one piece of anything else weighs, as typed in. */
  const [pieceWeight, setPieceWeight] = useState('')
  const piece = counted ?? { unit: 'piece', pack_g: toGrams(Number(pieceWeight), units) }

  /** Only for a food of which nothing but the calories is known. */
  const [name, setName] = useState('')
  const [kcal, setKcal] = useState('')

  /** Foods that are done, but not saved yet. */
  const [list, setList] = useState<MeasuredFood[]>([])
  const empty = !food && !gaps && typed === '' && name === '' && kcal === ''
  const count = list.length + (empty ? 0 : 1)

  const [savedMeals, setSavedMeals] = useState<SavedMeal[] | null>(null)
  /** Whether these foods should also be saved as a meal, and its name. */
  const [saveAsMeal, setSaveAsMeal] = useState(false)
  const [mealName, setMealName] = useState('')

  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    openDialog(dialog.current!)
    const failed = (reason: Error) => setMessage(reason.message)
    fetchProducts().then(setProducts, failed)
    fetchSavedMeals().then(setSavedMeals, failed)
  }, [])

  function choose(next: KnownFood | null, packGrams: number | null) {
    setProduct(null)
    setNewCode(null)
    setKeep(false)
    setFood(next)
    setGaps(null)
    setMeasure('weight')
    setTyped(packGrams ? String(fromGrams(packGrams, units)) : '')
    setCounted(null)
    setPieceWeight(packGrams ? String(fromGrams(packGrams, units)) : '')
    setName('')
    setKcal('')
    setMessage('')
  }

  function chooseProduct(id: string) {
    const product = products.find((one) => String(one.id) === id)
    if (!product) return choose(null, null)
    const { name, portions } = product
    choose({ name, per100g: product }, null)
    setProduct(product)
    const known =
      portions.kind === 'pack'
        ? portions
        : portions.piece_g && { unit: 'piece', pack_g: portions.piece_g }
    if (known) {
      setCounted(known)
      setMeasure('pieces')
      setTyped('1')
    }
  }

  function changeMeasure(next: typeof measure) {
    setMeasure(next)
    if (next === 'pieces') return setTyped('1')
    const grams = Math.round(Number(typed) * piece.pack_g * 10) / 10
    setTyped(grams ? String(fromGrams(grams, units)) : '')
  }

  function measured({ name, per100g }: KnownFood): MeasuredFood {
    const portions = product?.portions
    if (measure === 'pieces') {
      const count = Number(typed)
      const { pack_g, unit } = piece
      return {
        ...piecesAsFood(name, per100g, count, piece),
        grams: count * pack_g,
        step_g: pack_g * (portions?.kind === 'pack' ? portions.fraction : 1),
        pack: { pack_g, unit },
      }
    }
    const grams = toGrams(Number(typed), units)
    const step_g = portions?.kind === 'mass' ? portions.step_g : 10
    return { ...gramsAsFood(name, per100g, grams), grams, step_g, pack: null }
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
      const digits = code.replace(/\D/g, '')
      if (chooseOwn(digits)) return
      const match = await lookUpBarcode(code).catch((reason) => {
        if (reason instanceof ApiError && reason.status === 404) return null
        throw reason
      })
      chooseMatch(match, digits)
    })

  /** Chooses the food with this barcode, if it is in the pantry. */
  function chooseOwn(digits: string) {
    const own = products.find(({ barcode }) => barcode && barcode === digits)
    if (!own) return false
    chooseProduct(String(own.id))
    amount.current!.focus()
    return true
  }

  /** null if Open Food Facts does not have it. */
  function chooseMatch(match: BarcodeMatch | null, digits: string) {
    if (match && isComplete(match.nutrition)) {
      choose({ name: match.name || t.unnamedProduct, per100g: match.nutrition }, match.pack_g)
      amount.current!.focus()
    } else {
      choose(null, match?.pack_g ?? null)
      setGaps(match ?? NOTHING_KNOWN)
      setMessage(match ? t.valuesMissing : t.productUnknown)
    }
    setNewCode(digits)
  }

  /** The food in the form. Without one, a message says what is missing. */
  function readForm(form: HTMLFormElement): MeasuredFood | null {
    if (source === 'calories') {
      return {
        name: name.trim() || t.somethingElse,
        amount: '',
        kcal: Number(kcal),
        carbs_g: null,
        protein_g: null,
        fat_g: null,
        grams: null,
        step_g: null,
        pack: null,
      }
    }
    if (food || gaps) return measured(food ?? readFood(form, t))
    const missing = {
      pantry: t.chooseProduct,
      search: t.searchFirst,
      barcode: t.scanFirst,
      saved: t.chooseSavedMeal,
    }
    setMessage(missing[source])
    return null
  }

  function addMore(form: HTMLFormElement) {
    if (!form.reportValidity()) return
    const next = readForm(form)
    if (!next) return
    run(async () => {
      await updatePantry(form)
      setList([...list, next])
      choose(null, null)
    })
  }

  /** Puts a scanned food into the pantry if the user wants that. For one that is
      already there it saves what a piece weighs, so that is only asked once. */
  async function updatePantry(form: HTMLFormElement) {
    if (newCode !== null && keep) {
      const { name, per100g } = food ?? readFood(form, t)
      const pieces = measure === 'pieces' ? Number(typed) : null
      const grams = pieces === null ? toGrams(Number(typed), units) : pieces * piece.pack_g
      const added = await addProduct({
        name: name.slice(0, 100),
        barcode: newCode || null,
        in_stock: true,
        ...per100g,
        portions: portionsFor(grams, pieces),
        meals: [meal],
      })
      // Trying again after an error must not add it twice.
      setProducts((all) => [...all, added])
      setProduct(added)
      setNewCode(null)
      return
    }
    if (!product || product.portions.kind !== 'mass' || counted || measure !== 'pieces') return
    const portions = { ...product.portions, piece_g: piece.pack_g }
    const changed = await changeProduct(product.id, { ...product, portions })
    setProducts((all) => all.map((one) => (one.id === changed.id ? changed : one)))
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    // A number or name that was typed in but not looked up must not get lost silently.
    const data = new FormData(form)
    const listOnly = list.length > 0 && empty && !data.get('barcode') && !data.get('search')
    const last = listOnly ? null : readForm(form)
    if (!last && !listOnly) return
    run(async () => {
      // First, because after an error here nothing must have been added yet.
      await updatePantry(form)
      const foods = last ? [...list, last] : list
      if (saveAsMeal && foods.length > 1) {
        // Trying again after an error only replaces it.
        await saveMeal({ name: mealName.trim() || joinedNames(foods), meal, foods })
        onMealsChanged?.()
      }
      onSaved(await addToToday(meal, foods))
    })
  }

  return (
    <dialog ref={dialog} aria-label={t.addFood} onClose={onClose}>
      {/* With a list, the fields for the next food can stay empty. */}
      <form onSubmit={save} noValidate={list.length > 0 && empty}>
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

        <fieldset className="five">
          <legend>{t.from}</legend>
          {(Object.keys(SOURCES) as Source[]).map((option) => (
            <label key={option} title={t[option]}>
              <input
                type="radio"
                name="source"
                aria-label={t[option]}
                checked={source === option}
                onChange={() => {
                  setSource(option)
                  choose(null, null)
                }}
              />
              <Icon path={SOURCES[option]} />
            </label>
          ))}
        </fieldset>

        {/* A new key empties the field for the next food. */}
        {source === 'pantry' && (
          <label className="input" key={list.length}>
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

        {(source === 'barcode' || source === 'search') && (
          <>
            {source === 'barcode' ? (
              <BarcodeField key={list.length} label={t.barcodeNumber} busy={busy} onLookUp={lookUp} />
            ) : (
              <FoodSearch
                key={list.length}
                busy={busy}
                onType={() => choose(null, null)}
                onChoose={(match) => {
                  const digits = match.barcode ?? ''
                  if (!chooseOwn(digits)) chooseMatch(match, digits)
                }}
              />
            )}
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

        {source === 'saved' ? (
          <SavedMeals
            meals={savedMeals}
            busy={busy}
            room={MAX_FOODS - list.length}
            onChoose={(chosen) => {
              setList([...list, ...chosen.foods])
              setMealName(chosen.name)
              setMessage('')
            }}
            onChange={(meals) => {
              setSavedMeals(meals)
              onMealsChanged?.()
            }}
          />
        ) : source === 'calories' ? (
          <div className="columns two">
            <label className="input">
              {t.nameOptional}
              <span>
                <input
                  maxLength={100}
                  autoComplete="off"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </span>
            </label>
            <label className="input">
              {t.caloriesEaten}
              <span>
                <NumberInput
                  inputMode="numeric"
                  required
                  min={1}
                  max={5000}
                  value={kcal}
                  onChange={(event) => setKcal(event.target.value)}
                />
                kcal
              </span>
            </label>
          </div>
        ) : (
          <>
            <div className="measured">
              <label className="input">
                {t.amount}
                <span>
                  <NumberInput
                    ref={amount}
                    required
                    min={measure === 'pieces' ? 0.1 : fromGrams(1, units)}
                    max={
                      measure === 'weight'
                        ? fromGrams(MAX_GRAMS, units)
                        : // At least one, however heavy it is.
                          Math.max(1, Math.floor(MAX_GRAMS / (piece.pack_g || 1)))
                    }
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                  />
                </span>
              </label>
              <fieldset className="two">
                <legend>{t.measured}</legend>
                {(['weight', 'pieces'] as const).map((option) => (
                  <label key={option}>
                    <input
                      type="radio"
                      name="measure"
                      checked={measure === option}
                      onChange={() => changeMeasure(option)}
                    />
                    <span>{option === 'weight' ? foodUnit(units) : packUnit('piece', t)}</span>
                  </label>
                ))}
              </fieldset>
            </div>
            {measure === 'pieces' && !counted && (
              <label className="input">
                {t.oneWeighs}
                <span>
                  <NumberInput
                    required
                    min={fromGrams(1, units)}
                    max={fromGrams(MAX_GRAMS, units)}
                    value={pieceWeight}
                    onChange={(event) => setPieceWeight(event.target.value)}
                  />
                  {foodUnit(units)}
                </span>
              </label>
            )}
            {newCode !== null && (
              <label className="keep">
                {t.addToPantry}
                <input
                  type="checkbox"
                  className="toggle"
                  checked={keep}
                  onChange={(event) => setKeep(event.target.checked)}
                />
              </label>
            )}
          </>
        )}

        {list.length > 0 && (
          <Section
            title={t.foods(list.length)}
            summary={`${Math.round(total(list).kcal)} kcal`}
            // A saved meal shows what is in it.
            open={source === 'saved'}
          >
            <ul className="list">
              {list.map((one, index) => (
                <li key={index}>
                  <span className="name">{one.name}</span>
                  <span>
                    {one.amount ? amountText(one.amount, units, t) : `${Math.round(one.kcal)} kcal`}
                  </span>
                  <button
                    type="button"
                    className="remove"
                    aria-label={t.remove(one.name)}
                    disabled={busy}
                    onClick={() => setList(list.filter((other) => other !== one))}
                  >
                    <Icon path="M7 7l10 10M17 7L7 17" />
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {count > 1 && (
          <>
            <label className="keep">
              {t.saveAsMeal}
              <input
                type="checkbox"
                className="toggle"
                checked={saveAsMeal}
                onChange={(event) => setSaveAsMeal(event.target.checked)}
              />
            </label>
            {saveAsMeal && (
              <label className="input">
                {t.mealName}
                <span>
                  <input
                    maxLength={100}
                    autoComplete="off"
                    placeholder={joinedNames(food ? [...list, food] : list)}
                    value={mealName}
                    onChange={(event) => setMealName(event.target.value)}
                  />
                </span>
              </label>
            )}
          </>
        )}

        <div className="actions three">
          <p role="status">
            {apiText(message, t) ||
              (food && measured(food).kcal > 0 && `${Math.round(measured(food).kcal)} kcal`)}
          </p>
          <button type="button" className="button" onClick={() => dialog.current!.close()}>
            {t.cancel}
          </button>
          <button
            type="button"
            className="button"
            // One place is left for the food added with the last button.
            disabled={busy || source === 'saved' || list.length >= MAX_FOODS - 1}
            onClick={(event) => addMore(event.currentTarget.form!)}
          >
            {t.addMore}
          </button>
          <button
            type="submit"
            className="button strong"
            disabled={busy}
          >
            {t.add}
            {list.length > 0 && ` (${count})`}
          </button>
        </div>
      </form>
    </dialog>
  )
}
