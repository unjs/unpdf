import { describe, expect, it } from 'vitest'
import { extractImages, getDocumentProxy } from '../src/index'
import { getPDF, isWorkerd } from './utils'

describe('canvasMaxAreaInBytes', () => {
  // PDF.js keeps the first limit it sets, and only workerd isolates this file.
  it.runIf(isWorkerd)('extracts a 4096×4096 JPEG 2000 image in full size', async () => {
    const pdf = await getDocumentProxy(await getPDF('large-jpeg2000.pdf'), {
      canvasMaxAreaInBytes: 4 * 4096 * 4096,
    })
    const [image] = await extractImages(pdf, 3)
    await pdf.loadingTask.destroy()

    expect(image!.width).toBe(4096)
  })
})
