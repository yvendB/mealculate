import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { addProduct, CATEGORIES, type Category, changeProduct, deleteProduct, fetchProducts, type Product } from './api.ts'
import { Icon } from './Icon.tsx'
import { CHECK_CIRCLE, CROSS, PLUS } from './icons.ts'
import { apiText, numberText, packUnit, useTexts } from './language.ts'
import { ProductDialog } from './ProductDialog.tsx'
import { foldAway } from './removed.ts'
import type { Texts } from './texts/en.ts'
import { SelectionBar } from './SelectionBar.tsx'
import { Toast } from './Toast.tsx'
import { TrashButton } from './TrashButton.tsx'
import { foodWeight, fromGrams, type Units, useUnits } from './units.ts'
import { useKept } from './useKept.ts'
import { useLongPress } from './useLongPress.ts'
import { useConfirming, useDone, useUnfold } from './useRemoving.ts'

/** Keeps something short in one line. */
const together = (text: string) => text.replaceAll(' ', '\u00a0')

function portionText({ portions }: Product, units: Units, t: Texts): string {
  if (portions.kind === 'mass')
    return together(
      t.range(numberText(fromGrams(portions.min_g, units), t), foodWeight(portions.max_g, units, t)),
    )
  const pack = t.packWeight(foodWeight(portions.pack_g, units, t), packUnit(portions.unit, t))
  return portions.open_g > 0 ? `${pack}, ${t.open(foodWeight(portions.open_g, units, t))}` : pack
}

/** Waits for all of them, also if one fails. */
async function forEach<Item>(items: Item[], action: (item: Item) => Promise<unknown>) {
  const results = await Promise.allSettled(items.map(action))
  const failed = results.find((result) => result.status === 'rejected')
  if (failed) throw failed.reason
}

/** The rows of the list: the products by category, each with a heading above. */
function toRows(products: Product[]): (Product | Category)[] {
  // A single heading that says "Other" helps nobody.
  if (products.every(({ category }) => (category ?? 'other') === 'other')) return products
  return CATEGORIES.flatMap((category) => {
    const members = products.filter((product) => (product.category ?? 'other') === category)
    return members.length > 0 ? [category, ...members] : []
  })
}

const keyOf = (row: Product | Category) => (typeof row === 'string' ? row : row.id)

/** Everything the suggestions are made from. */
export function Pantry() {
  const t = useTexts()
  const units = useUnits()
  const [products, setProducts] = useKept<Product[]>('products')
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useConfirming<number>()
  const { done, report, clear } = useDone()

  const rows = products && toRows(products)
  const list = useRef<HTMLUListElement>(null)
  useUnfold(
    list,
    rows?.map(keyOf),
  )

  // After every change the list is loaded again, so it always shows what is
  // really in the database.
  const load = useCallback(
    () =>
      fetchProducts().then(
        (loaded) => {
          setProducts(loaded)
          setError('')
        },
        (reason: Error) => setError(reason.message),
      ),
    [setProducts],
  )

  useEffect(() => {
    load()
  }, [load])

  /** Set while products are being selected. */
  const [selection, setSelection] = useState<number[] | null>(null)
  const chosen = products?.filter(({ id }) => selection?.includes(id)) ?? []

  function select(ids: number[]) {
    // Its message would be on top of the bar for the selection.
    clear()
    setConfirming(null)
    setSelection(ids)
  }
  const press = useLongPress((product: Product) => selection ?? select([product.id]))

  function tap(product: Product) {
    if (!selection) return setEditing(product)
    const { id } = product
    setSelection(selection.includes(id) ? selection.filter((one) => one !== id) : [...selection, id])
  }

  /** Says if it worked, and shows the error if not. */
  async function change(action: () => Promise<unknown>) {
    setBusy(true)
    try {
      await action()
      await load()
      return true
    } catch (reason) {
      // With several products, some of them may have changed.
      await load()
      setError((reason as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const nameOf = (some: Product[]) => (some.length === 1 ? some[0].name : t.foods(some.length))

  const setInStock = (some: Product[], in_stock: boolean) =>
    change(() => forEach(some, (one) => changeProduct(one.id, { ...one, in_stock })))

  async function switchChosen(in_stock: boolean) {
    const changed = chosen.filter((one) => one.in_stock !== in_stock)
    setSelection(null)
    if (await setInStock(changed, in_stock))
      report((in_stock ? t.switchedOn : t.switchedOff)(nameOf(changed)), () =>
        forEach(changed, (one) => changeProduct(one.id, one)),
      )
  }

  async function remove(some: Product[]) {
    const ids = some.map(({ id }) => id)
    const left = products!.filter(({ id }) => !ids.includes(id))
    // The heading goes too if nothing is left below it.
    const keys = toRows(left).map(keyOf)
    const fold = foldAway(
      ([...list.current!.children] as HTMLElement[]).filter(
        (_, index) => !keys.includes(keyOf(rows![index])),
      ),
    )
    setConfirming(null)
    setSelection(null)
    const worked = await change(async () => {
      try {
        await Promise.all([forEach(ids, deleteProduct), fold?.finished])
        // Without waiting for the new list, so that the rows are gone in the same moment
        // in which the animation ends.
        flushSync(() => setProducts(left))
      } finally {
        fold?.end()
      }
    })
    if (worked) report(t.removed(nameOf(some)), () => forEach(some, addProduct))
  }

  return (
    <section className="pantry" aria-label={t.pantry}>
      <div className="pantry-title">
        <h2>{t.pantry}</h2>
        {(selection || (products && products.length > 0)) && (
          <button
            type="button"
            className="button"
            disabled={busy}
            aria-label={selection ? t.done : t.selectFoods}
            title={selection ? t.done : t.selectFoods}
            onClick={() => (selection ? setSelection(null) : select([]))}
          >
            <Icon path={selection ? CROSS : CHECK_CIRCLE} />
          </button>
        )}
        <button
          type="button"
          className="button strong"
          aria-label={t.addProduct}
          title={t.addProduct}
          onClick={() => setEditing('new')}
        >
          <Icon path={PLUS} />
        </button>
      </div>
      <p className="pantry-help">{t.pantryHelp}</p>

      <p className="notice" role="status">
        {apiText(error, t) || (products?.length === 0 && t.pantryEmpty)}
      </p>

      <ul className={selection ? 'products selecting' : 'products'} ref={list}>
        {rows?.map((product) =>
          typeof product === 'string' ? (
            <li key={product} className="category">
              <h3>{t.categories[product]}</h3>
            </li>
          ) : (
            <li key={product.id} className={product.in_stock ? '' : 'out'}>
              <button
                type="button"
                className="product"
                aria-pressed={selection ? selection.includes(product.id) : undefined}
                {...press(product, () => tap(product))}
              >
                <span className="name">{product.name}</span>
                <span className="detail">
                  {together(`${numberText(product.kcal, t)} kcal ${t.per100g.toLowerCase()} ·`)}{' '}
                  {portionText(product, units, t)}
                </span>
                {product.warnings.map((warning) => (
                  <span className="detail warning" key={warning}>
                    {t.checkValues(apiText(warning, t))}
                  </span>
                ))}
              </button>
              <input
                type="checkbox"
                role="switch"
                className="toggle"
                aria-label={t.inStock(product.name)}
                checked={product.in_stock}
                disabled={selection !== null}
                onChange={(event) => setInStock([product], event.target.checked)}
              />
              {selection ? (
                <span className="check">
                  <Icon path="M5 12.5l4.5 4.5L19 7.5" />
                </span>
              ) : (
                <TrashButton
                  name={product.name}
                  confirming={confirming === product.id}
                  disabled={busy}
                  onAsk={() => setConfirming(product.id)}
                  onRemove={() => remove([product])}
                />
              )}
            </li>
          ),
        )}
      </ul>

      {editing && (
        <ProductDialog
          product={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            load()
          }}
        />
      )}
      {/* Not inside of the page, which moves when it is swiped away. */}
      {chosen.length > 0 &&
        createPortal(
          <SelectionBar
            count={chosen.length}
            on={chosen.every(({ in_stock }) => !in_stock)}
            onSwitch={() => switchChosen(chosen.every(({ in_stock }) => !in_stock))}
            onRemove={() => remove(chosen)}
          />,
          document.body,
        )}
      {done &&
        createPortal(
          <Toast
            key={done.id}
            text={done.text}
            onUndo={async () => {
              if (await change(done.undo)) clear()
            }}
          />,
          document.body,
        )}
    </section>
  )
}
