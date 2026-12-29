import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { FoodDialog } from './FoodDialog.tsx'
import { ProductDialog } from './ProductDialog.tsx'

const CODE = '4006381333931'
const MINCE = {
  barcode: CODE,
  name: 'Minced beef',
  pack_g: 500,
  nutrition: { kcal: 220, carbs_g: null, protein_g: null, fat_g: null },
}
const QUARK = {
  id: 7,
  name: 'My quark',
  barcode: CODE,
  kcal: 60,
  carbs_g: 4,
  protein_g: 12,
  fat_g: 0.2,
  portions: { kind: 'pack', pack_g: 250, unit: 'pack' },
}

const readBarcode = vi.hoisted(() => vi.fn())
vi.mock('./barcodeReader.ts', () => ({ readBarcode }))

const track = { stop: vi.fn(), getCapabilities: vi.fn(() => ({})), applyConstraints: vi.fn(async () => {}) }
const getUserMedia = vi.fn<(constraints: object) => Promise<object>>()

function mockApi(products: object[], [status, answer]: [number, object]) {
  const mock = vi.fn<typeof fetch>(async (path, init) => {
    if (path === '/api/products' && init!.method === 'POST')
      return Response.json({ ...JSON.parse(init!.body as string), id: 9 })
    if (path === '/api/products') return Response.json(products)
    if (path === `/api/barcodes/${CODE}`) return Response.json(answer, { status })
    return Response.json([])
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

const field = (label: string | RegExp) => screen.getByLabelText<HTMLInputElement>(label)
const fill = (label: string | RegExp, value: string) =>
  fireEvent.change(field(label), { target: { value } })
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
  readBarcode.mockResolvedValue(CODE)
  track.stop.mockClear()
  getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [track], getVideoTracks: () => [track] })
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('a scan fills in the known values and goes on with the first gap', async () => {
  mockApi([], [200, MINCE])
  render(<ProductDialog product={null} onClose={() => {}} onSaved={() => {}} />)

  click('Scan barcode')

  expect(await screen.findByText('Some values are missing. Copy them from the packet.')).toBeTruthy()
  expect(field(/^Barcode/).value).toBe(CODE)
  expect(field(/^Name/).value).toBe('Minced beef')
  expect(field(/^kcal/).value).toBe('220')
  // The focus moves right after the text is shown.
  await waitFor(() => expect(document.activeElement).toBe(field(/^Carbs/)))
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

test('the light can be switched on and off, if the camera has one', async () => {
  mockApi([], [200, MINCE])
  readBarcode.mockResolvedValue(undefined)
  track.getCapabilities.mockReturnValueOnce({ torch: true })
  render(<ProductDialog product={null} onClose={() => {}} onSaved={() => {}} />)

  click('Scan barcode')
  const light = await screen.findByRole('button', { name: 'Light', pressed: false })
  fireEvent.click(light)
  await screen.findByRole('button', { name: 'Light', pressed: true })
  fireEvent.click(light)
  await screen.findByRole('button', { name: 'Light', pressed: false })

  expect(track.applyConstraints.mock.calls).toEqual([
    [{ advanced: [{ torch: true }] }],
    [{ advanced: [{ torch: false }] }],
  ])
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

test('an unknown food can be tracked with the values from the packet', async () => {
  const api = mockApi([], [404, { detail: 'Open Food Facts does not know this barcode.' }])
  const onSaved = vi.fn()
  render(<FoodDialog meal="lunch" onClose={() => {}} onSaved={onSaved} />)

  fireEvent.click(field('Barcode'))
  click('Scan barcode')
  await screen.findByText('Open Food Facts does not know it. Copy the values from the packet.')
  fill('Name', 'Steak')
  fill('kcal', '120')
  fill(/^Carbs/, '0')
  fill(/^Protein/, '23')
  fill(/^Fat/, '3')
  fill(/^Amount/, '200')
  click('Add')

  await waitFor(() => expect(onSaved).toHaveBeenCalled())
  const [, init] = api.mock.calls.find(([path]) => path === '/api/entries')!
  expect(JSON.parse(init!.body as string).foods).toEqual([
    { name: 'Steak', amount: '200 g', kcal: 240, carbs_g: 0, protein_g: 46, fat_g: 6 },
  ])
})

test('a scanned food goes into the pantry only if the user wants that', async () => {
  const complete = { ...MINCE, nutrition: { kcal: 220, carbs_g: 0, protein_g: 20, fat_g: 15 } }
  const api = mockApi([], [200, complete])
  render(<FoodDialog meal="lunch" onClose={() => {}} onSaved={() => {}} />)
  const added = () =>
    api.mock.calls
      .filter(([path, init]) => path === '/api/products' && init!.method === 'POST')
      .map(([, init]) => JSON.parse(init!.body as string))

  fireEvent.click(field('Barcode'))
  click('Scan barcode')
  await screen.findByText('Minced beef')
  expect(field('Add to pantry?').checked).toBe(false)
  click('Add more')
  await screen.findByText('1 food')
  expect(added()).toEqual([])

  click('Scan barcode')
  fireEvent.click(await screen.findByLabelText('Add to pantry?'))
  fireEvent.click(field('piece'))
  fill(/^Amount/, '2')
  fill(/^One weighs/, '125')
  click('Add more')
  await screen.findByText('2 foods')
  expect(added()).toEqual([
    {
      name: 'Minced beef',
      barcode: CODE,
      in_stock: true,
      ...complete.nutrition,
      portions: { kind: 'pack', pack_g: 125, unit: 'piece', fraction: 1, max_packs: 2, open_g: 0 },
      meals: ['lunch'],
    },
  ])

  // Now it is known, so the question is gone.
  click('Scan barcode')
  await waitFor(() => expect(field(/^Amount/).value).toBe('1'))
  expect(screen.queryByLabelText('Add to pantry?')).toBeNull()
})

test('a food from the pantry is recognised, with the values saved there', async () => {
  const api = mockApi([QUARK], [200, MINCE])
  render(<FoodDialog meal="lunch" onClose={() => {}} onSaved={() => {}} />)
  await screen.findByText('My quark') // in the list of the pantry

  fireEvent.click(field('Barcode'))
  click('Scan barcode')

  // One pack of 250 g.
  await waitFor(() => expect(field(/^Amount/).value).toBe('1'))
  expect(screen.getByText('My quark')).toBeTruthy()
  expect(api.mock.calls.map(([path]) => path)).toEqual(['/api/products'])
})
