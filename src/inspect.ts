import type { OptionalContentConfig, PDFDocumentProxy } from 'unpdf/pdfjs'
import type * as PDFJS from 'unpdf/pdfjs'
import type { Bounds } from './_internal/operator-list'
import type { DocumentSource, PageSelection } from './utils'
import { getUnitSquareBounds, walkOperatorList } from './_internal/operator-list'
import { registerImageDecoders } from './image-decoders'
import { getResolvedPDFJS, isPDFDocumentProxy, mapPages, withDocument } from './utils'

const WHITESPACE_PATTERN = /\s/g

export interface PageInspection {
  /** Characters of all text on the page, visible or not, whitespace excluded. */
  textLength: number
  /**
   * Characters that paint nothing: drawn with text rendering mode 3 or 7 –
   * typically the OCR layer of a scan – or in a layer the document hides.
   * Whitespace excluded.
   */
  invisibleTextLength: number
  /** Image XObjects, inline images, and image masks painted on the page. */
  imageCount: number
  /**
   * Fraction of the page's view box covered by images, from 0 to 1. Overlapping
   * images count once, and a rotated or skewed image counts with its
   * axis-aligned bounds.
   */
  imageCoverage: number
}

/**
 * Measures the text and images of every page, such as to tell scanned pages
 * from born-digital ones. Where that line lies is left to the caller.
 */
export async function inspectPages(
  source: DocumentSource | PDFDocumentProxy,
  options: PageSelection = {},
): Promise<{ totalPages: number; pages: PageInspection[] }> {
  registerImageDecoders()

  return await withDocument(source, async (pdf) => {
    const { OPS } = await getResolvedPDFJS()
    const optionalContentConfig = await pdf.getOptionalContentConfig()
    // Releasing a page drops objects that concurrent work on a caller-owned
    // proxy may still wait for, so only pages of own documents are released.
    const shouldReleasePages = !isPDFDocumentProxy(source)
    const pages = await mapPages(pdf, options.pages, (pageNumber) =>
      inspectPage(pdf, pageNumber, OPS, optionalContentConfig, shouldReleasePages),
    )

    return { totalPages: pdf.numPages, pages }
  })
}

async function inspectPage(
  document: PDFDocumentProxy,
  pageNumber: number,
  ops: typeof PDFJS.OPS,
  optionalContentConfig: OptionalContentConfig,
  shouldReleasePage: boolean,
): Promise<PageInspection> {
  const page = await document.getPage(pageNumber)
  const [textContent, operatorList] = await Promise.all([
    page.getTextContent(),
    page.getOperatorList(),
  ])

  const textLength = textContent.items.reduce(
    (sum, item) => sum + ('str' in item ? countCharacters(item.str) : 0),
    0,
  )
  let invisibleTextLength = 0
  const imageBounds: Bounds[] = []

  for (const { fn, args, transform, textRenderingMode, isVisible } of walkOperatorList(
    operatorList,
    ops,
    optionalContentConfig,
  )) {
    // PDF.js turns every text-showing operator into `showText`, with glyph
    // objects and spacing numbers as its first argument.
    if (fn === ops.showText && (!isVisible || textRenderingMode === 3 || textRenderingMode === 7)) {
      for (const glyph of args[0]) {
        if (typeof glyph === 'object' && glyph?.unicode) {
          invisibleTextLength += countCharacters(glyph.unicode)
        }
      }
    } else if (
      isVisible &&
      (fn === ops.paintImageXObject ||
        fn === ops.paintInlineImageXObject ||
        fn === ops.paintImageMaskXObject)
    ) {
      imageBounds.push(getUnitSquareBounds(transform))
    }
  }

  if (shouldReleasePage) {
    page.cleanup()
  }

  return {
    textLength,
    invisibleTextLength,
    imageCount: imageBounds.length,
    imageCoverage: getCoverage(imageBounds, page.view),
  }
}

function countCharacters(text: string): number {
  return Array.from(text.replace(WHITESPACE_PATTERN, '')).length
}

/**
 * Computes the fraction of a view box the union of boxes covers, exactly, in
 * O(n log n) time: sweeps a line from left to right and keeps the length it
 * crosses covered in a segment tree over the boxes' y coordinates.
 */
function getCoverage(boxes: Bounds[], view: number[]): number {
  const [viewX0, viewY0, viewX1, viewY1] = view as [number, number, number, number]
  const viewArea = (viewX1 - viewX0) * (viewY1 - viewY0)
  if (viewArea <= 0) {
    return 0
  }

  const clippedBoxes = boxes
    .map((box) => ({
      x0: Math.max(box.x, viewX0),
      x1: Math.min(box.x + box.width, viewX1),
      y0: Math.max(box.y, viewY0),
      y1: Math.min(box.y + box.height, viewY1),
    }))
    .filter((box) => box.x0 < box.x1 && box.y0 < box.y1)
  if (clippedBoxes.length === 0) {
    return 0
  }

  // Box edges on the vertical axis, bounding the leaves of the segment tree.
  const ys = [...new Set(clippedBoxes.flatMap((box) => [box.y0, box.y1]))].sort((a, b) => a - b)
  const yIndices = new Map(ys.map((y, index) => [y, index]))
  const intervalCount = ys.length - 1
  // Per node: how many boxes span its whole range, and the length covered within it.
  const spanCounts = new Int32Array(4 * intervalCount)
  const coveredLengths = new Float64Array(4 * intervalCount)

  // Adds `delta` to the box count over the intervals `from` to `to`, exclusive,
  // below the node that holds the intervals `low` to `high`.
  const update = (
    node: number,
    low: number,
    high: number,
    from: number,
    to: number,
    delta: number,
  ): void => {
    if (to <= low || high <= from) {
      return
    }

    if (from <= low && high <= to) {
      spanCounts[node]! += delta
    } else {
      const middle = (low + high) >> 1
      update(2 * node, low, middle, from, to, delta)
      update(2 * node + 1, middle, high, from, to, delta)
    }

    coveredLengths[node] =
      spanCounts[node]! > 0
        ? ys[high]! - ys[low]!
        : high - low === 1
          ? 0
          : coveredLengths[2 * node]! + coveredLengths[2 * node + 1]!
  }

  const events = clippedBoxes
    .flatMap((box) => {
      const from = yIndices.get(box.y0)!
      const to = yIndices.get(box.y1)!
      return [
        { x: box.x0, from, to, delta: 1 },
        { x: box.x1, from, to, delta: -1 },
      ]
    })
    .sort((a, b) => a.x - b.x)

  let area = 0
  let previousX = events[0]!.x

  for (const { x, from, to, delta } of events) {
    area += coveredLengths[1]! * (x - previousX)
    update(1, 0, intervalCount, from, to, delta)
    previousX = x
  }

  return area / viewArea
}
