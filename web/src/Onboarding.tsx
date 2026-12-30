import { useEffect, useRef, useState } from 'react'
import { type Account, addProduct, fetchProducts, finishOnboarding, type Product } from './api.ts'
import { Consent } from './Consent.tsx'
import { GoalForm } from './GoalForm.tsx'
import { Icon } from './Icon.tsx'
import { apiText, type Language, useTexts } from './language.ts'
import { LanguageChoice } from './LanguageChoice.tsx'
import { ProductDialog } from './ProductDialog.tsx'
import { STAPLE_NAMES, type StapleName, stapleProduct } from './staples.ts'
import { useToday } from './useToday.ts'

const STEPS = ['language', 'consent', 'goal', 'pantry'] as const

interface PantryStepProps {
  /** The staples that are ticked. They are saved at the end. */
  chosen: StapleName[]
  onChoose: (chosen: StapleName[]) => void
  onFinished: () => void
}

function PantryStep({ chosen, onChoose, onFinished }: PantryStepProps) {
  const t = useTexts()
  const [products, setProducts] = useState<Product[]>([])
  const [editing, setEditing] = useState<Product | 'scan' | 'type' | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () => fetchProducts().then(setProducts, (reason: Error) => setError(reason.message))
  useEffect(() => {
    load()
  }, [])

  async function finish() {
    setBusy(true)
    setError('')
    let left = chosen
    try {
      for (const name of chosen) {
        await addProduct(stapleProduct(name, t))
        left = left.filter((other) => other !== name)
      }
      await finishOnboarding()
      onFinished()
    } catch (reason) {
      // What is saved is in the list now, so trying again does not add it twice.
      onChoose(left)
      load()
      setError((reason as Error).message)
      setBusy(false)
    }
  }

  return (
    <>
      <h2>{t.atHome}</h2>
      <div className="chips" role="group" aria-label={t.atHome}>
        {STAPLE_NAMES.map((name) => (
          <label key={name}>
            <input
              type="checkbox"
              checked={chosen.includes(name)}
              disabled={busy}
              onChange={(event) =>
                onChoose(
                  event.target.checked
                    ? [...chosen, name]
                    : chosen.filter((other) => other !== name),
                )
              }
            />
            {t.staples[name]}
          </label>
        ))}
      </div>

      <div className="group">
        <h3>{t.everythingElse}</h3>
        <p className="detail">{t.brandsDiffer}</p>
        <div className="columns two">
          <button type="button" className="button strong" onClick={() => setEditing('scan')}>
            {t.scan}
          </button>
          <button type="button" className="button" onClick={() => setEditing('type')}>
            {t.typeIn}
          </button>
        </div>
        {products.map((product) => (
          <button
            type="button"
            className="setting"
            key={product.id}
            onClick={() => setEditing(product)}
          >
            <strong>{product.name}</strong>
          </button>
        ))}
      </div>

      <div className="actions">
        <p role="status">{apiText(error, t)}</p>
        <button type="button" className="button strong" disabled={busy} onClick={finish}>
          {t.done}
        </button>
      </div>

      {editing && (
        <ProductDialog
          product={typeof editing === 'string' ? null : editing}
          scan={editing === 'scan'}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            load()
          }}
        />
      )}
    </>
  )
}

interface Props {
  account: Account
  language: Language
  onLanguage: (language: Language) => void
  onConsent: () => void
  onFinished: () => void
  /** Called after signing out and after deleting the account. */
  onLeave: () => void
}

/** What a new account sees first: language, consent, goal, pantry. */
export function Onboarding(props: Props) {
  const { account, language, onLanguage, onConsent, onFinished, onLeave } = props
  const t = useTexts()
  const { day, load } = useToday()
  const [index, setIndex] = useState(0)
  const [chosen, setChosen] = useState<StapleName[]>([])
  // Decided once, so the number of steps stays the same after agreeing.
  const [steps] = useState(() =>
    STEPS.filter((name) => name !== 'consent' || account.consent === 'missing'),
  )
  const step = steps[index]
  const next = () => setIndex(index + 1)

  // The button that was pressed is gone, so the next step starts at its top.
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    section.current!.focus({ preventScroll: true })
    document.documentElement.scrollTop = 0
  }, [index])

  const position = t.step(index + 1, steps.length)
  return (
    <section className="narrow onboarding" aria-label={position} tabIndex={-1} ref={section}>
      <div className="steps">
        {index > 0 && (
          <button
            type="button"
            className="icon-button"
            aria-label={t.back}
            onClick={() => setIndex(index - 1)}
          >
            <Icon path="M15 5l-7 7 7 7" />
          </button>
        )}
        <progress value={index + 1} max={steps.length} aria-label={position} />
      </div>

      {step === 'language' && (
        <>
          <h2>{t.language}</h2>
          <LanguageChoice language={language} onLanguage={onLanguage} />
          <div className="actions">
            <button type="button" className="button strong" onClick={next}>
              {t.next}
            </button>
          </div>
        </>
      )}
      {step === 'consent' && (
        <Consent
          account={account}
          language={language}
          onGiven={() => {
            onConsent()
            next()
          }}
          onLeave={onLeave}
        />
      )}
      {step === 'goal' && (
        <GoalForm
          goal={day?.goal ?? null}
          body={day?.body ?? null}
          submitText={t.next}
          cancelText={t.skip}
          onCancel={next}
          onSaved={() => {
            load() // For coming back to this step.
            next()
          }}
        />
      )}
      {step === 'pantry' && (
        <PantryStep chosen={chosen} onChoose={setChosen} onFinished={onFinished} />
      )}
    </section>
  )
}
