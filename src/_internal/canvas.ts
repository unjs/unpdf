import type { Canvas, SKRSContext2D } from '@napi-rs/canvas'
import { interopDefault } from '../utils'

export interface CanvasAndContext {
  canvas: HTMLCanvasElement | Canvas
  context: CanvasRenderingContext2D | SKRSContext2D
}

/** The shape of the document-level canvas factory PDF.js exposes as `canvasFactory`. */
export interface PDFCanvasFactory {
  create: (width: number, height: number) => CanvasAndContext
  /** Resizes a canvas in place, absent from custom factories that skip `BaseCanvasFactory`. */
  reset?: (canvasAndContext: CanvasAndContext, width: number, height: number) => void
  destroy: (canvasAndContext: CanvasAndContext) => void
}

interface CanvasPixelBudget {
  /** Caps summed on each check, so an `Infinity` cap that ends leaves no `NaN` behind. */
  caps: number[]
  livePixels: number
  /**
   * Pixels of each canvas created while a render runs. Replaced once none runs,
   * so the canvases of a failed render, which PDF.js never destroys, stop counting.
   */
  pixelsByCanvas: WeakMap<CanvasAndContext['canvas'], number>
}

let resolvedCanvasModule: typeof import('@napi-rs/canvas') | undefined

const pixelBudgetsByFactory = new WeakMap<PDFCanvasFactory, CanvasPixelBudget>()

export async function resolveCanvasModule(
  canvasImport: () => Promise<typeof import('@napi-rs/canvas')>,
): Promise<void> {
  resolvedCanvasModule ??= await interopDefault(canvasImport())

  // Share the resolved module with the serverless PDF.js build: its baked-in
  // `NodeCanvasFactory` (the default document-level factory of `getDocument`)
  // resolves `@napi-rs/canvas` through this global symbol.
  ;(globalThis as Record<PropertyKey, unknown>)[Symbol.for('unpdf.canvasModule')] =
    resolvedCanvasModule
}

/**
 * Injects the `DOMMatrix` and `Path2D` constructors of `@napi-rs/canvas` into
 * the global scope, which the PDF.js display layer instantiates while
 * rendering. Only the legacy `pdfjs-dist` build polyfills them itself.
 *
 * @remarks
 * `DOMMatrix` is always set because {@link polyfillDOMMatrix} may have
 * installed a minimal stub – the real `@napi-rs/canvas` implementation must
 * take precedence for rendering.
 */
export function injectCanvasConstructors(): void {
  if (!resolvedCanvasModule) return

  globalThis.DOMMatrix = resolvedCanvasModule.DOMMatrix as unknown as typeof DOMMatrix

  if (typeof globalThis.Path2D === 'undefined')
    globalThis.Path2D = resolvedCanvasModule.Path2D as unknown as typeof Path2D
}

/**
 * Caps the pixels a document's canvases hold at once while a render runs on
 * it – the page's own and the intermediate ones PDF.js creates for soft masks
 * and transparency groups, which nest without a limit of their own. Renders
 * running on one document at once pool their caps. Returns a function that
 * ends the render's share.
 */
export function limitCanvasPixels(factory: PDFCanvasFactory, maxPixels: number): () => void {
  const budget = pixelBudgetsByFactory.get(factory) ?? wrapCanvasFactory(factory)
  budget.caps.push(maxPixels)

  return () => {
    budget.caps.splice(budget.caps.indexOf(maxPixels), 1)
    if (budget.caps.length === 0) {
      budget.livePixels = 0
      budget.pixelsByCanvas = new WeakMap()
    }
  }
}

/** Counts the canvases of a factory against the caps of the renders running on it. */
function wrapCanvasFactory(factory: PDFCanvasFactory): CanvasPixelBudget {
  const budget: CanvasPixelBudget = { caps: [], livePixels: 0, pixelsByCanvas: new WeakMap() }
  pixelBudgetsByFactory.set(factory, budget)

  const create = factory.create.bind(factory)
  const reset = factory.reset?.bind(factory)
  const destroy = factory.destroy.bind(factory)

  const assertRoomFor = (pixels: number): void => {
    if (budget.caps.length === 0) {
      return
    }

    const maxPixels = budget.caps.reduce((sum, cap) => sum + cap, 0)
    // Negated, so a size of `NaN` throws too.
    if (!(budget.livePixels + pixels <= maxPixels)) {
      throw new Error(
        `Rendering would hold more than ${maxPixels} canvas pixels at once, the maxCanvasPixels of the renders running on the document.`,
      )
    }
  }
  const countCanvas = (canvas: CanvasAndContext['canvas'], pixels: number): void => {
    if (budget.caps.length > 0) {
      budget.livePixels += pixels
      budget.pixelsByCanvas.set(canvas, pixels)
    }
  }
  const releaseCanvas = (canvas: CanvasAndContext['canvas']): void => {
    budget.livePixels -= budget.pixelsByCanvas.get(canvas) ?? 0
    budget.pixelsByCanvas.delete(canvas)
  }

  factory.create = (width, height) => {
    assertRoomFor(width * height)
    const canvasAndContext = create(width, height)
    countCanvas(canvasAndContext.canvas, width * height)
    return canvasAndContext
  }

  if (reset) {
    factory.reset = (canvasAndContext, width, height) => {
      releaseCanvas(canvasAndContext.canvas)
      assertRoomFor(width * height)
      reset(canvasAndContext, width, height)
      countCanvas(canvasAndContext.canvas, width * height)
    }
  }

  factory.destroy = (canvasAndContext) => {
    releaseCanvas(canvasAndContext.canvas)
    destroy(canvasAndContext)
  }

  return budget
}
