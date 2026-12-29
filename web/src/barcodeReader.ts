import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url'

// Safari has no barcode reader of its own, so this one comes with the page. It is
// a separate file of about 1 MB, which Scanner.tsx loads when it is first needed.
// By default the library would get it from another server.
prepareZXingModule({ overrides: { locateFile: () => wasm }, fireImmediately: true })

/** The number of a barcode in the picture. Only the kinds that are on food. */
export async function readBarcode(picture: ImageData): Promise<string | undefined> {
  const [found] = await readBarcodes(picture, {
    formats: ['EAN13', 'EAN8'],
    maxNumberOfSymbols: 1,
  })
  return found?.text
}
