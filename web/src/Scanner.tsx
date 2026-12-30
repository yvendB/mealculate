import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Icon } from './Icon.tsx'
import { useTexts } from './language.ts'
import { openDialog } from './openDialog.ts'

/** The names of the texts. */
type Problem = 'cameraBlocked' | 'cameraFailed' | 'cameraNeedsHttps'

interface Props {
  onClose: () => void
  onFound: (code: string) => void
}

function cameraProblem(reason: unknown): Problem {
  const name = reason instanceof DOMException ? reason.name : ''
  if (name === 'NotAllowedError') return 'cameraBlocked'
  return 'cameraFailed'
}

// TypeScript does not know about the light of a camera yet.
type LightSetting = MediaTrackConstraintSet & { torch?: boolean }

const hasLight = (track: MediaStreamTrack) =>
  Boolean((track.getCapabilities?.() as LightSetting | undefined)?.torch)

/** Shows the camera until it sees a barcode. */
export function Scanner({ onClose, onFound }: Props) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  // Browsers hide the camera from pages without HTTPS, except on localhost.
  const [problem, setProblem] = useState<Problem | null>(() =>
    navigator.mediaDevices ? null : 'cameraNeedsHttps',
  )
  /** null as long as there is no camera with a light. */
  const [lamp, setLamp] = useState<MediaStreamTrack | null>(null)
  // Kept here, because older iPhones report the wrong state.
  const [lit, setLit] = useState(false)
  const found = useEffectEvent(onFound)

  async function switchLight() {
    const torch: LightSetting = { torch: !lit }
    try {
      await lamp!.applyConstraints({ advanced: [torch] })
      setLit(!lit)
    } catch {
      setLamp(null) // It has a light, but not one we can use.
    }
  }

  useEffect(() => {
    let stopped = false
    let camera: MediaStream | undefined
    const stop = () => {
      stopped = true
      camera?.getTracks().forEach((track) => track.stop())
    }

    async function scan() {
      const reader = import('./barcodeReader.ts')
      reader.catch(() => {}) // Reported below, once the camera runs.

      camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      })
      // Closed while the browser was still asking for permission.
      if (stopped) return stop()

      const screen = video.current!
      screen.srcObject = camera
      await screen.play()
      setLamp(camera.getVideoTracks().find(hasLight) ?? null)

      const { readBarcode } = await reader
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d', { willReadFrequently: true })!
      while (!stopped) {
        // The size changes when the phone is turned.
        canvas.width = screen.videoWidth
        canvas.height = screen.videoHeight
        if (canvas.width > 0) {
          context.drawImage(screen, 0, 0)
          const code = await readBarcode(context.getImageData(0, 0, canvas.width, canvas.height))
          if (code && !stopped) {
            stop()
            found(code)
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
    }

    openDialog(dialog.current!)
    if (navigator.mediaDevices) {
      scan().catch((reason) => {
        if (stopped) return
        stop()
        setProblem(cameraProblem(reason))
      })
    }
    return stop
  }, [])

  return (
    <dialog
      ref={dialog}
      className="scanner"
      aria-label={t.scanBarcode}
      onClose={(event) => {
        // React would also tell the dialog around this one.
        event.stopPropagation()
        onClose()
      }}
    >
      {/* Without playsInline an iPhone opens its own video player. */}
      <video ref={video} muted playsInline />
      {!problem && <div className="frame" />}
      <p role="status">{problem && t[problem]}</p>
      <div className="controls">
        <button type="button" className="button strong" onClick={() => dialog.current!.close()}>
          {problem ? t.back : t.cancel}
        </button>
        {lamp && !problem && (
          <button
            type="button"
            className="button light"
            aria-label={t.light}
            aria-pressed={lit}
            onClick={switchLight}
          >
            <Icon path="M13 2 4 14h7l-1 8 9-12h-7z" />
          </button>
        )}
      </div>
    </dialog>
  )
}
