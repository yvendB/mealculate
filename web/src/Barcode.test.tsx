import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ProductDialog } from './ProductDialog.tsx'

const CODE = '4006381333931'
const MINCE = {
  barcode: CODE,
  name: 'Minced beef',
  pack_g: 500,
  nutrition: { kcal: 220, carbs_g: null, protein_g: null, fat_g: null },
}
vi.mock('./barcodeReader.ts', () => ({ readBarcode: async () => CODE }))

const track = { stop: vi.fn() }
const getUserMedia = vi.fn<(constraints: object) => Promise<object>>()

function mockApi(products: object[], [status, answer]: [number, object]) {
  const mock = vi.fn<typeof fetch>(async (path) => {
    if (path === '/api/products') return Response.json(products)
    if (path === `/api/barcodes/${CODE}`) return Response.json(answer, { status })
    return Response.json([])
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

const field = (label: string | RegExp) => screen.getByLabelText<HTMLInputElement>(label)
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  // jsdom has no modal dialogs, no camera and no canvas.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLMediaElement.prototype.play = async () => {}
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { value: 640, configurable: true })
  HTMLCanvasElement.prototype.getContext = (() => ({
    drawImage: () => {},
    getImageData: () => ({}),
  })) as never
  track.stop.mockClear()
  getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [track] })
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('a scan fills in the number and looks it up', async () => {
  mockApi([], [200, { ...MINCE, nutrition: { kcal: 220, carbs_g: 0, protein_g: 19, fat_g: 16 } }])
  render(<ProductDialog product={null} onClose={() => {}} onSaved={() => {}} />)

  click('Scan barcode')

  expect(await screen.findByDisplayValue('Minced beef')).toBeTruthy()
  expect(field(/^Barcode/).value).toBe(CODE)
  expect(track.stop).toHaveBeenCalled()
  expect(screen.queryByRole('dialog', { name: 'Scan barcode' })).toBeNull()
})

test('closing the camera switches it off and keeps the form open', async () => {
  mockApi([], [200, MINCE])
  getUserMedia.mockReturnValue(new Promise(() => {}))
  const onClose = vi.fn()
  render(<ProductDialog product={null} onClose={onClose} onSaved={() => {}} />)

  click('Scan barcode')
  fireEvent(screen.getByRole('dialog', { name: 'Scan barcode' }), new Event('close'))

  expect(screen.queryByRole('dialog', { name: 'Scan barcode' })).toBeNull()
  expect(onClose).not.toHaveBeenCalled()
})

test('says so when the camera is blocked', async () => {
  mockApi([], [200, MINCE])
  getUserMedia.mockRejectedValue(new DOMException('no', 'NotAllowedError'))
  render(<ProductDialog product={null} onClose={() => {}} onSaved={() => {}} />)

  click('Scan barcode')

  expect(await screen.findByText('The camera is blocked. Allow it, or type the number.')).toBeTruthy()
})

test('says so when the page has no HTTPS', async () => {
  mockApi([], [200, MINCE])
  vi.stubGlobal('navigator', {})
  render(<ProductDialog product={null} onClose={() => {}} onSaved={() => {}} />)

  click('Scan barcode')

  expect(await screen.findByText('The camera needs HTTPS. Type the number instead.')).toBeTruthy()
})
