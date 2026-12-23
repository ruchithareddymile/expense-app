import { convertReceiptImage } from './api'
import { parseReceipt } from './receiptParser'

// Photos are shrunk to this size before reading. Bigger is slower and not more accurate.
const SCAN_MAX_SIDE = 2000

async function openImage(file) {
  try {
    return await createImageBitmap(file)
  } catch {
    return null
  }
}

// Returns a JPEG that is small enough to read quickly.
async function prepareImage(file) {
  let bitmap = await openImage(file)

  if (!bitmap) {
    // This browser can't open the photo (iPhone HEIC in Chrome), so the backend turns it into a JPEG.
    const jpeg = await convertReceiptImage(file, SCAN_MAX_SIDE)
    bitmap = await openImage(jpeg)
    if (!bitmap) throw new Error('This photo could not be opened.')
  }

  const scale = Math.min(1, SCAN_MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)

  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff' // a see-through PNG would otherwise turn black
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('This photo could not be prepared.'))),
      'image/jpeg',
      0.92
    )
  })
}

export function canScan(file) {
  if (!file) return false
  return file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)
}

// Reads the text on the receipt photo and finds the amount, date and store name.
// onProgress gets { loading: true } while the reader downloads, then { percent } while it reads.
export async function scanReceipt(file, onProgress) {
  const image = await prepareImage(file)

  // loaded only when someone scans, so the rest of the app stays small and fast
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        onProgress?.({ percent: Math.round(m.progress * 100) })
      } else {
        onProgress?.({ loading: true })
      }
    },
  })

  try {
    const { data } = await worker.recognize(image)
    return parseReceipt(data.text)
  } finally {
    await worker.terminate()
  }
}
