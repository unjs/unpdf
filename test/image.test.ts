import * as canvas from '@napi-rs/canvas'
import { describe, expect, it, vi } from 'vitest'
import { definePDFJSModule, getDocumentProxy, renderPageAsImage } from '../src/index'
import { getPDF } from './utils'

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff]

describe('renderPageAsImage', () => {
  it('renders a PDF as image', async () => {
    const result = await renderPageAsImage(await getPDF('pdflatex-image.pdf'), 1, {
      canvasImport: () => import('@napi-rs/canvas'),
    })

    expect(result).toBeInstanceOf(Uint8Array)
    expect(Array.from(result.subarray(0, 8))).toEqual(PNG_SIGNATURE)
  })

  it('encodes a lower JPEG quality into fewer bytes', async () => {
    const render = async (quality: number) =>
      renderPageAsImage(await getPDF('pdflatex-image.pdf'), 1, {
        canvasImport: () => import('@napi-rs/canvas'),
        format: 'jpeg',
        quality,
      })
    const [lowQuality, highQuality] = await Promise.all([render(0.1), render(0.9)])

    expect(Array.from(lowQuality.subarray(0, 3))).toEqual(JPEG_SIGNATURE)
    expect(lowQuality.length).toBeLessThan(highQuality.length / 2)
  })

  it('renders a PDF as data URL', async () => {
    const result = await renderPageAsImage(await getPDF('pdflatex-image.pdf'), 1, {
      canvasImport: () => import('@napi-rs/canvas'),
      toDataURL: true,
    })

    expect(result).toMatch(/^data:image\/png;base64,/)
  })

  it('renders a PDF as a JPEG data URL with format jpeg', async () => {
    const result = await renderPageAsImage(await getPDF('pdflatex-image.pdf'), 1, {
      canvasImport: () => import('@napi-rs/canvas'),
      format: 'jpeg',
      toDataURL: true,
    })

    expect(result).toMatch(/^data:image\/jpeg;base64,/)
  })

  it.each([
    ['scale', 0],
    ['width', 0],
    ['height', 0],
    ['width', 0.5],
  ])('rejects a %s of %s', async (option, size) => {
    await expect(
      renderPageAsImage(await getPDF('pdflatex-image.pdf'), 1, {
        canvasImport: () => import('@napi-rs/canvas'),
        [option]: size,
      }),
    ).rejects.toThrow('Invalid canvas size')
  })

  it.each([
    // The scaled page side comes out just below each of these sizes.
    { fixture: 'pdflatex-image.pdf', option: 'height', size: 1000, expected: [707, 1000] },
    { fixture: 'sample.pdf', option: 'width', size: 650, expected: [650, 919] },
    // The height, which isn't asked for, comes out just below 201 too.
    { fixture: 'form.pdf', option: 'width', size: 201, expected: [201, 201] },
  ] as const)(
    'renders a page at the full $option of $size',
    async ({ fixture, option, size, expected }) => {
      const result = await renderPageAsImage(await getPDF(fixture), 1, {
        canvasImport: () => import('@napi-rs/canvas'),
        [option]: size,
      })

      const { loadImage } = await import('@napi-rs/canvas')
      const { width, height } = await loadImage(result)
      expect([width, height]).toEqual(expected)
    },
  )

  it('rejects a page that renders to more pixels than maxCanvasPixels', async () => {
    await expect(
      renderPageAsImage(await getPDF('pdflatex-image.pdf'), 1, {
        canvasImport: () => import('@napi-rs/canvas'),
        maxCanvasPixels: 100,
      }),
    ).rejects.toThrow('Page 1 renders to')
  })

  it('rejects a page beyond the default maxCanvasPixels', async () => {
    await expect(
      renderPageAsImage(await getPDF('pdflatex-image.pdf'), 1, {
        canvasImport: () => import('@napi-rs/canvas'),
        scale: 20,
      }),
    ).rejects.toThrow('Page 1 renders to')
  })

  it('renders an A4 scan at its own 600 dpi within the default maxCanvasPixels', async () => {
    const result = await renderPageAsImage(await getPDF('scan-600-dpi.pdf'), 1, {
      canvasImport: () => import('@napi-rs/canvas'),
      scale: 600 / 72,
    })

    const { createCanvas, loadImage } = await import('@napi-rs/canvas')
    const context = createCanvas(1, 1).getContext('2d')
    context.drawImage(await loadImage(result), 0, 0)
    expect(Array.from(context.getImageData(0, 0, 1, 1).data)).toEqual([0, 0, 0, 255])
  })

  it('renders a page whose canvas fills maxCanvasPixels exactly', async () => {
    const result = await renderPageAsImage(await getPDF('scanned-pages.pdf'), 3, {
      canvasImport: () => import('@napi-rs/canvas'),
      // The page comes out at 29×14.5, which a canvas cuts to 29×14.
      width: 29,
      maxCanvasPixels: 29 * 14,
    })

    expect(Array.from(result.subarray(0, 8))).toEqual(PNG_SIGNATURE)
  })

  it('counts the intermediate canvases of a soft mask against maxCanvasPixels', async () => {
    // The 200×200 page alone fits, but not beside its soft mask canvases.
    await expect(
      renderPageAsImage(await getPDF('transparency.pdf'), 1, {
        canvasImport: () => import('@napi-rs/canvas'),
        maxCanvasPixels: 200 * 200,
      }),
    ).rejects.toThrow('canvas pixels at once')
  })

  it('applies the maxCanvasPixels of a later render on the same proxy', async () => {
    const pdf = await getDocumentProxy(await getPDF('transparency.pdf'))
    const render = (maxCanvasPixels?: number) =>
      renderPageAsImage(pdf, 1, { canvasImport: () => import('@napi-rs/canvas'), maxCanvasPixels })

    try {
      await render()
      await expect(render(200 * 200)).rejects.toThrow('canvas pixels at once')
    } finally {
      await pdf.loadingTask.destroy()
    }
  })

  it('renders with @napi-rs/canvas when a DOM shim defines `document`', async () => {
    // Forget the canvas module earlier tests shared with PDF.js.
    vi.stubGlobal(Symbol.for('unpdf.canvasModule'), undefined)
    vi.stubGlobal('document', {})

    try {
      const result = await renderPageAsImage(await getPDF('pdflatex-image.pdf'), 1, {
        canvasImport: () => import('@napi-rs/canvas'),
      })

      expect(Array.from(result.subarray(0, 8))).toEqual(PNG_SIGNATURE)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('renders a page with a soft mask from a pre-built document proxy', async () => {
    // Intermediate canvases (soft masks, transparency groups) come from the
    // built-in PDF.js canvas factory, which must resolve `@napi-rs/canvas` once
    // `canvasImport` has been provided.
    const pdf = await getDocumentProxy(await getPDF('transparency.pdf'))
    const result = await renderPageAsImage(pdf, 1, {
      canvasImport: () => import('@napi-rs/canvas'),
    })

    expect(Array.from(result.subarray(0, 8))).toEqual(PNG_SIGNATURE)
  })
})

describe('page.render', () => {
  it('paints a tiling pattern through the legacy pdfjs-dist build', async () => {
    // A fresh module instance, so the build's top-level `DOMMatrix` polyfill
    // runs again in the shared test process.
    const legacyBuildURL = `${import.meta.resolve('pdfjs-dist/legacy/build/pdf.mjs')}?direct-render`
    vi.stubGlobal('DOMMatrix', undefined)
    // `pdfjs-dist` would otherwise run on the worker the serverless build leaves
    // under this global.
    vi.stubGlobal('pdfjsWorker', undefined)
    definePDFJSModule(() => import(/* @vite-ignore */ legacyBuildURL))

    let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined

    try {
      pdf = await getDocumentProxy(await getPDF('tiling-pattern.pdf'))
      const page = await pdf.getPage(1)
      const viewport = page.getViewport({ scale: 1 })
      const target = canvas.createCanvas(viewport.width, viewport.height)

      await page.render({ canvas: target as unknown as HTMLCanvasElement, viewport }).promise

      expect(Array.from(target.getContext('2d').getImageData(10, 10, 1, 1).data)).toEqual([
        255, 0, 0, 255,
      ])
    } finally {
      vi.unstubAllGlobals()
      // @ts-expect-error: Dynamic import from package build.
      definePDFJSModule(() => import('../dist/pdfjs'))
      await pdf?.loadingTask.destroy()
    }
  })
})
