import { useCallback, useEffect, useState } from 'react'
import { changeProduct, fetchProducts, type Product } from './api.ts'
import { apiText, numberText, packUnit, useTexts } from './language.ts'
import { ProductDialog } from './ProductDialog.tsx'
import type { Texts } from './texts/en.ts'
import { foodWeight, fromGrams, type Units, useUnits } from './units.ts'
import { useKept } from './useKept.ts'

function portionText({ portions }: Product, units: Units, t: Texts): string {
  if (portions.kind === 'mass')
    return t.range(numberText(fromGrams(portions.min_g, units), t), foodWeight(portions.max_g, units, t))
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

  async function setInStock(product: Product, in_stock: boolean) {
    try {
      await changeProduct(product.id, { ...product, in_stock })
      await load()
    } catch (reason) {
      setError((reason as Error).message)
    }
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

      <ul className="products">
        {products?.map((product) => (
          <li key={product.id} className={product.in_stock ? '' : 'out'}>
            <button type="button" className="product" onClick={() => setEditing(product)}>
              <span className="name">{product.name}</span>
              <span className="detail">
                {numberText(product.kcal, t)} kcal {t.per100g.toLowerCase()} · {portionText(product, units, t)}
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
    </section>
  )
}
