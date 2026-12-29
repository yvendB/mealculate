import { useEffect, useEffectEvent, useRef, useState } from 'react'

interface Props {
  onClose: () => void
  onFound: (code: string) => void
}

function cameraProblem(reason: unknown): string {
  const name = reason instanceof DOMException ? reason.name : ''
  if (name === 'NotAllowedError') return 'The camera is blocked. Allow it, or type the number.'
  return 'The camera did not start. Type the number instead.'
}

/** Shows the camera until it sees a barcode. */
export function Scanner({ onClose, onFound }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  // Browsers hide the camera from pages without HTTPS, except on localhost.
  const [problem, setProblem] = useState(() =>
    navigator.mediaDevices ? '' : 'The camera needs HTTPS. Type the number instead.',
  )
  const found = useEffectEvent(onFound)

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

    dialog.current!.showModal()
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
      aria-label="Scan barcode"
      onClose={(event) => {
        // React would also tell the dialog around this one.
        event.stopPropagation()
        onClose()
      }}
    >
      {/* Without playsInline an iPhone opens its own video player. */}
      <video ref={video} muted playsInline />
      {!problem && <div className="frame" />}
      <p role="status">{problem}</p>
      <button type="button" className="button strong" onClick={() => dialog.current!.close()}>
        {problem ? 'Back' : 'Cancel'}
      </button>
    </dialog>
  )
}
