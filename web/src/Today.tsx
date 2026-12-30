import { useRef } from 'react'
import { useTexts } from './language.ts'
import { TrashButton } from './TrashButton.tsx'
import { useConfirming, useUnfold } from './useRemoving.ts'

export interface Row {
  key: string
  name: string
  detail?: string
  kcal: number
  /** Without it there is nothing more to see. */
  onOpen?: () => void
  /** Gets the row in the list. */
  onRemove: (row: HTMLElement) => void
}

interface Props {
  title: string
  rows: Row[]
  busy: boolean
  /** The key of a row that something was just added to. */
  fresh?: string
}

/** The meals of today, or the activities. */
export function Today({ title, rows, busy, fresh }: Props) {
  const t = useTexts()
  const [confirming, setConfirming] = useConfirming<string>()
  const list = useRef<HTMLUListElement>(null)
  useUnfold(
    list,
    rows.map(({ key }) => key),
  )

  return (
    <section className="today" aria-label={title}>
      <h2>
        {title} <small>{Math.round(rows.reduce((sum, { kcal }) => sum + kcal, 0))} kcal</small>
      </h2>
      {rows.length === 0 && <p>{t.nothingYet}</p>}
      <ul className="products" ref={list}>
        {rows.map(({ key, name, detail, kcal, onOpen, onRemove }) => {
          const content = (
            <>
              <span className="name">
                {name}
                {detail && <small> {detail}</small>}
              </span>{' '}
              <span>{Math.round(kcal)} kcal</span>
            </>
          )
          return (
            <li key={key} className={key === fresh ? 'fresh' : ''}>
              {onOpen ? (
                <button type="button" className="product" onClick={onOpen}>
                  {content}
                </button>
              ) : (
                <div className="product">{content}</div>
              )}
              <TrashButton
                name={name}
                confirming={confirming === key}
                disabled={busy}
                onAsk={() => setConfirming(key)}
                onRemove={(row) => {
                  setConfirming(null)
                  onRemove(row)
                }}
              />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
