import type { OptionalContentConfig, PDFOperatorList } from 'unpdf/pdfjs'
import type * as PDFJS from 'unpdf/pdfjs'

const IDENTITY_MATRIX: Matrix = [1, 0, 0, 1, 0, 0]

/** Affine transform `[a, b, c, d, e, f]`, mapping `(x, y)` to `(a·x + c·y + e, b·x + d·y + f)`. */
export type Matrix = [number, number, number, number, number, number]

/**
 * Axis-aligned box in PDF user space, origin bottom-left: in the coordinates of
 * the page's `/MediaBox`, unrotated by its `/Rotate`, and unscaled by its
 * `/UserUnit`.
 */
export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

export interface Operation {
  fn: number
  args: any
  /** Current transformation matrix at the time of the operation, mapping into PDF user space. */
  transform: Matrix
  /** PDF text rendering mode (`Tr`), where 3 and 7 draw no visible glyphs. */
  textRenderingMode: number
  /** Whether the operation lies outside of optional content the document hides by default. */
  isVisible: boolean
}

interface GraphicsState {
  transform: Matrix
  textRenderingMode: number
}

/**
 * Walks an operator list in painting order, with the graphics state each
 * operation draws with and whether it is visible. Skips the content of soft
 * masks, which only modulates transparency.
 */
export function* walkOperatorList(
  operatorList: PDFOperatorList,
  ops: typeof PDFJS.OPS,
  optionalContentConfig: OptionalContentConfig,
): Generator<Operation> {
  const stateStack: GraphicsState[] = []
  let state: GraphicsState = { transform: IDENTITY_MATRIX, textRenderingMode: 0 }
  // Counters beside the stacks keep the visibility check constant-time however
  // deep a document nests groups and marked content.
  const softMaskGroupFlags: boolean[] = []
  let softMaskGroupCount = 0
  const contentVisibilityFlags: boolean[] = []
  let hiddenContentCount = 0

  for (let i = 0; i < operatorList.fnArray.length; i++) {
    const fn = operatorList.fnArray[i]!
    const args = operatorList.argsArray[i]

    if (fn === ops.save) {
      stateStack.push(state)
    } else if (fn === ops.restore || fn === ops.paintFormXObjectEnd || fn === ops.endAnnotation) {
      state = stateStack.pop() ?? state
    } else if (fn === ops.transform) {
      state = { ...state, transform: multiplyMatrices(state.transform, args) }
    } else if (fn === ops.paintFormXObjectBegin) {
      stateStack.push(state)
      const [formMatrix] = args
      if (formMatrix) {
        state = { ...state, transform: multiplyMatrices(state.transform, formMatrix) }
      }
    } else if (fn === ops.beginAnnotation) {
      // Like PDF.js' canvas, draw an annotation appearance from the page's base
      // state, mapped onto the annotation rectangle by `transform` and `matrix`.
      stateStack.push(state)
      const [, , annotationTransform, appearanceMatrix] = args
      state = {
        transform: multiplyMatrices(Array.from(annotationTransform) as Matrix, appearanceMatrix),
        textRenderingMode: 0,
      }
    } else if (fn === ops.setTextRenderingMode) {
      state = { ...state, textRenderingMode: args[0] }
    } else if (fn === ops.beginGroup) {
      const isSoftMask = Boolean(args[0]?.smask)
      softMaskGroupFlags.push(isSoftMask)
      softMaskGroupCount += Number(isSoftMask)
    } else if (fn === ops.endGroup) {
      softMaskGroupCount -= Number(softMaskGroupFlags.pop() ?? false)
    } else if (fn === ops.beginMarkedContent) {
      contentVisibilityFlags.push(true)
    } else if (fn === ops.beginMarkedContentProps) {
      const [tag, properties] = args
      const isVisible = tag !== 'OC' || optionalContentConfig.isVisible(properties)
      contentVisibilityFlags.push(isVisible)
      hiddenContentCount += Number(!isVisible)
    } else if (fn === ops.endMarkedContent) {
      hiddenContentCount -= Number(!(contentVisibilityFlags.pop() ?? true))
    }

    if (softMaskGroupCount > 0) {
      continue
    }

    yield { fn, args, ...state, isVisible: hiddenContentCount === 0 }
  }
}

/**
 * Maps the unit square, which PDF images are drawn into, through a transform
 * and returns the axis-aligned box around the result.
 */
export function getUnitSquareBounds(transform: Matrix): Bounds {
  const [a, b, c, d, e, f] = transform
  const xs = [e, a + e, c + e, a + c + e]
  const ys = [f, b + f, d + f, b + d + f]
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)

  return {
    x: minX,
    y: minY,
    width: Math.max(...xs) - minX,
    height: Math.max(...ys) - minY,
  }
}

/** Applies `inner` first, then `outer`, like `cm` concatenating onto the current matrix. */
function multiplyMatrices(outer: Matrix, inner: ArrayLike<number>): Matrix {
  const [a, b, c, d, e, f] = outer
  const [a2, b2, c2, d2, e2, f2] = Array.from(inner) as Matrix

  return [
    a * a2 + c * b2,
    b * a2 + d * b2,
    a * c2 + c * d2,
    b * c2 + d * d2,
    a * e2 + c * f2 + e,
    b * e2 + d * f2 + f,
  ]
}
