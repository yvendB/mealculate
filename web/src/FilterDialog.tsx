import { useEffect, useRef, useState } from 'react'
import { fetchProducts, MAX_WANTED, type Product } from './api.ts'
import { apiText, useTexts } from './language.ts'
import { openDialog } from './openDialog.ts'

interface Props {
  wanted: Product[]
  onChange: (wanted: Product[]) => void
  onClose: () => void
}

/** Food from the pantry to tick. The suggestions follow at once. */
export function FilterDialog({ wanted, onChange, onClose }: Props) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    openDialog(dialog.current!)
    fetchProducts().then(
      (loaded) => setProducts(loaded.filter((product) => product.in_stock)),
      (reason: Error) => setError(reason.message),
    )
  }, [])

  const isWanted = (product: Product) => wanted.some(({ id }) => id === product.id)

  return (
    <dialog ref={dialog} className="filter" aria-label={t.onlyMealsWith} onClose={onClose}>
      <h2>{t.onlyMealsWith}</h2>
      <p className="detail">{t.filterHelp(MAX_WANTED)}</p>
      <div className="chips" role="group" aria-label={t.onlyMealsWith}>
        {products.map((product) => (
          <label key={product.id}>
            <input
              type="checkbox"
              checked={isWanted(product)}
              disabled={wanted.length >= MAX_WANTED && !isWanted(product)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...wanted, product]
                    : wanted.filter(({ id }) => id !== product.id),
                )
              }
            />
            {product.name}
          </label>
        ))}
      </div>

      <div className="actions">
        <p role="status">{apiText(error, t)}</p>
        <button
          type="button"
          className="button"
          disabled={wanted.length === 0}
          onClick={() => onChange([])}
        >
          {t.clear}
        </button>
        <button type="button" className="button strong" onClick={() => dialog.current!.close()}>
          {t.done}
        </button>
      </div>
    </dialog>
  )
}
