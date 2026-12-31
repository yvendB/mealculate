import type { ReactNode } from 'react'
import type { Budget, Nutrition } from './api.ts'
import { Icon } from './Icon.tsx'
import { BOOKMARK } from './icons.ts'
import { useTexts } from './language.ts'
import type { Texts } from './texts/en.ts'
import { amountText, useUnits } from './units.ts'

/** How far a value is from its target, as a coloured tag. */
function Difference({ off, children }: { off: number; children: string }) {
  const direction = off > 0 ? 'over' : off < 0 ? 'under' : ''
  return <span className={`diff ${direction}`}>{children}</span>
}

/** "4 kcal over", "19 kcal under", "On target" */
function kcalText(off: number, t: Texts): string {
  if (off === 0) return t.onTarget
  return off > 0 ? t.over(off) : t.under(-off)
}

/** "+2 g", "−2 g", "±0 g" */
function gramsText(off: number): string {
  const sign = off > 0 ? '+' : off < 0 ? '−' : '±'
  return `${sign}${Math.abs(off)} g`
}

interface Row {
  id: string | number
  name: string
  amount: string
  kcal: number
  note?: string | null
  /** Shows the amount in its place, with buttons to change it. */
  control?: ReactNode
  /** At the end of the row. */
  action?: ReactNode
}

interface Props {
  /** Of a meal the user has saved. */
  name?: string | null
  eatenRecently?: boolean
  total: Nutrition
  items: Row[]
  /** What the meal should come close to. Without it no differences are shown. */
  budget?: Budget
  /** Some macros are not known, so there can be more than the totals say. */
  incomplete?: boolean
}

/** What a meal consists of, inside a card: for suggestions and for eaten meals. */
export function MealContent({ name, eatenRecently, total, items, budget, incomplete }: Props) {
  const t = useTexts()
  const units = useUnits()
  const macros = [
    { label: t.carbs, actual: total.carbs_g, target: budget?.carbs_g },
    { label: t.protein, actual: total.protein_g, target: budget?.protein_g },
    { label: t.fat, actual: total.fat_g, target: budget?.fat_g },
  ]

  const kcalOff = budget && Math.round(total.kcal) - Math.round(budget.kcal)

  // The target sits at 95% of the bar, which leaves room to show going over.
  // For small budgets that is not enough room, so the bar grows to fit.
  const barKcal = budget ? Math.max(budget.kcal / 0.95, total.kcal) : total.kcal
  const percent = (kcal: number) => `${(kcal / barKcal) * 100}%`

  return (
    <>
      {(name || eatenRecently) && (
        <p className="known">
          {name && (
            <>
              <Icon path={BOOKMARK} />
              <strong>{name}</strong>
            </>
          )}
          {eatenRecently && <span>{t.eatenRecently}</span>}
        </p>
      )}
      <div className="total">
        <h3>
          {Math.round(total.kcal)} <small>kcal</small>
        </h3>
        {kcalOff !== undefined && <Difference off={kcalOff}>{kcalText(kcalOff, t)}</Difference>}
      </div>

      {/* How much each item adds, with a line where the calorie target is. */}
      <div className="bar" aria-hidden="true">
        {items.map((item) => (
          <span key={item.id} style={{ width: percent(item.kcal) }} />
        ))}
        {budget && <i style={{ left: percent(budget.kcal) }} />}
      </div>

      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <span className="name">{item.name}</span>
            {item.control || (
              <span className="amount">{amountText(item.amount, units, t)}</span>
            )}
            {item.action}
            {item.note && <span className="note">{item.note}</span>}
          </li>
        ))}
      </ul>

      <dl>
        {macros.map(({ label, actual, target }) => {
          const off = target == null ? null : Math.round(actual) - Math.round(target)
          return (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                {Math.round(actual)}
                {incomplete && '+'} g
                {off !== null && (
                  <>
                    {' '}
                    <Difference off={off}>{gramsText(off)}</Difference>
                  </>
                )}
              </dd>
            </div>
          )
        })}
      </dl>
    </>
  )
}
