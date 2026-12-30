import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { addProduct, changeProduct, deleteProduct, fetchProducts, type Product } from './api.ts'
import { apiText, numberText, packUnit, useTexts } from './language.ts'
import { ProductDialog } from './ProductDialog.tsx'
import { foldAway } from './removed.ts'
import type { Texts } from './texts/en.ts'
import { Toast } from './Toast.tsx'
import { TrashButton } from './TrashButton.tsx'
import { foodWeight, fromGrams, type Units, useUnits } from './units.ts'
import { useKept } from './useKept.ts'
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

  const list = useRef<HTMLUListElement>(null)
  useUnfold(
    list,
    products?.map(({ id }) => id),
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

  /** Says if it worked, and shows the error if not. */
  async function change(action: () => Promise<unknown>) {
    setBusy(true)
    try {
      await action()
      await load()
      return true
    } catch (reason) {
      setError((reason as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const setInStock = (product: Product, in_stock: boolean) =>
    change(() => changeProduct(product.id, { ...product, in_stock }))

  async function remove(product: Product, row: HTMLElement) {
    setConfirming(null)
    const fold = foldAway(row)
    const worked = await change(async () => {
      try {
        await Promise.all([deleteProduct(product.id), fold?.finished])
        // Without waiting for the new list, so that the row is gone in the same moment
        // in which the animation ends.
        flushSync(() => setProducts(products!.filter(({ id }) => id !== product.id)))
      } finally {
        fold?.end()
      }
    })
    if (worked) report(t.removed(product.name), () => addProduct(product))
  }

  return (
    <section className="pantry" aria-label={t.pantry}>
      <h2>{t.pantry}</h2>
      <div className="pantry-head">
        <p>{t.pantryHelp}</p>
        <button type="button" className="button strong" onClick={() => setEditing('new')}>
          {t.addProduct}
        </button>
      </div>

      <p className="notice" role="status">
        {apiText(error, t) || (products?.length === 0 && t.pantryEmpty)}
      </p>

      <ul className="products" ref={list}>
        {products?.map((product) => (
          <li key={product.id} className={product.in_stock ? '' : 'out'}>
            <button type="button" className="product" onClick={() => setEditing(product)}>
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
              onChange={(event) => setInStock(product, event.target.checked)}
            />
            <TrashButton
              name={product.name}
              confirming={confirming === product.id}
              disabled={busy}
              onAsk={() => setConfirming(product.id)}
              onRemove={(row) => remove(product, row)}
            />
          </li>
        ))}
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
