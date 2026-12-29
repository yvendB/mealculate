import { useRef, useState } from 'react'
import { Icon } from './Icon.tsx'
import { useTexts } from './language.ts'
import { Scanner } from './Scanner.tsx'

interface Props {
  label: string
  value?: string | null
  busy: boolean
  /** Without this the number is only filled in. */
  onLookUp?: (code: string) => void
}

/** The number of a barcode, typed in or read with the camera. */
export function BarcodeField({ label, value, busy, onLookUp }: Props) {
  const t = useTexts()
  const input = useRef<HTMLInputElement>(null)
  const [scanning, setScanning] = useState(false)

  return (
    <div className="barcode">
      <label className="input">
        {label}
        <span>
          <input
            ref={input}
            name="barcode"
            inputMode="numeric"
            autoComplete="off"
            defaultValue={value ?? ''}
          />
        </span>
      </label>
      {onLookUp && (
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => onLookUp(input.current!.value)}
        >
          {t.lookUp}
        </button>
      )}
      <button
        type="button"
        className="button strong scan"
        aria-label={t.scanBarcode}
        disabled={busy}
        onClick={() => setScanning(true)}
      >
        <Icon path="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 8v8M12 8v8M16 8v8" />
      </button>

      {scanning && (
        <Scanner
          onClose={() => setScanning(false)}
          onFound={(code) => {
            setScanning(false)
            input.current!.value = code
            onLookUp?.(code)
          }}
        />
      )}
    </div>
  )
}
