import { useEffect, useState } from 'react'
import { changeProduct, fetchProducts, type Product } from './api.ts'
import { ProductDialog } from './ProductDialog.tsx'

function portionText({ portions }: Product): string {
  if (portions.kind === 'mass') return `${portions.min_g} to ${portions.max_g} g`
  const open = portions.open_g > 0 ? `, ${portions.open_g} g open` : ''
  return `${portions.pack_g} g per ${portions.unit}${open}`
}

/** Everything the suggestions are made from. */
export function Pantry() {
  const [products, setProducts] = useState<Product[] | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Product | 'new' | null>(null)

  // After every change the list is loaded again, so it always shows what is
  // really in the database.
  const load = () =>
    fetchProducts().then(
      (loaded) => {
        setProducts(loaded)
        setError('')
      },
      (reason: Error) => setError(reason.message),
    )

  useEffect(() => {
    load()
  }, [])

  async function setInStock(product: Product, in_stock: boolean) {
    try {
      await changeProduct(product.id, { ...product, in_stock })
      await load()
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  return (
    <section className="pantry" aria-label="Pantry">
      <div className="pantry-head">
        <p>Switch off what you have run out of. Tap a product to change it.</p>
        <button type="button" className="button strong" onClick={() => setEditing('new')}>
          Add product
        </button>
      </div>

      <p className="notice" role="status">
        {error || (products?.length === 0 && 'Your pantry is empty.')}
      </p>

      <ul className="products">
        {products?.map((product) => (
          <li key={product.id} className={product.in_stock ? '' : 'out'}>
            <button type="button" className="product" onClick={() => setEditing(product)}>
              <span className="name">{product.name}</span>
              <span className="detail">
                {product.kcal} kcal per 100 g · {portionText(product)}
              </span>
              {product.warnings.map((warning) => (
                <span className="detail warning" key={warning}>
                  Check the values: {warning}
                </span>
              ))}
            </button>
            <input
              type="checkbox"
              role="switch"
              className="toggle"
              aria-label={`${product.name} in stock`}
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
