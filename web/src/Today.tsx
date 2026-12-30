import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './Icon.tsx'
import { useTexts } from './language.ts'
import { unfold } from './removed.ts'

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
  // Removing a row takes a second tap on the same button, within 4 seconds.
  const [confirming, setConfirming] = useState<string | null>(null)
  // How wide the button has to be for its question. CSS cannot animate to `auto`.
  const [asking, setAsking] = useState(0)
  useEffect(() => {
    if (!confirming) return
    const timer = setTimeout(() => setConfirming(null), 4000)
    return () => clearTimeout(timer)
  }, [confirming])

  // A row that is new in the list, or back in it, pushes the others apart.
  const list = useRef<HTMLUListElement>(null)
  const shown = useRef(rows.map(({ key }) => key))
  useLayoutEffect(() => {
    const before = shown.current
    shown.current = rows.map(({ key }) => key)
    rows.forEach(({ key }, index) => {
      if (!before.includes(key)) unfold(list.current!.children[index] as HTMLElement)
    })
  })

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
              <button
                type="button"
                className={confirming === key ? 'trash confirming' : 'trash'}
                aria-label={(confirming === key ? t.reallyRemove : t.remove)(name)}
                disabled={busy}
                style={{ '--asking': `${asking}px` } as CSSProperties}
                onClick={({ currentTarget: button }) => {
                  if (confirming !== key) {
                    setAsking(button.querySelector('span')!.offsetWidth)
                    return setConfirming(key)
                  }
                  setConfirming(null)
                  onRemove(button.closest('li')!)
                }}
              >
                {/* Both are always there, so that one can fade into the other. */}
                <Icon path="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
                <span>{t.removeShort}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
