import type { DocumentInitParameters, PDFDocumentProxy } from 'unpdf/pdfjs'
import type * as PDFJS from 'unpdf/pdfjs'
import { polyfillDOMMatrix } from './_internal/dommatrix-polyfill'

let pdfjsLoader: (() => Promise<any>) | undefined
let resolvedModule: Promise<typeof PDFJS> | undefined
let isWasmCompilable: boolean | undefined

/** A string is binary data, not a URL. */
export type DocumentSource =
  | NonNullable<DocumentInitParameters['data']>
  | Blob
  | URL
  | DocumentInitParameters

export interface PageSelection {
  /**
   * Numbers of the pages to process, counting from 1, in the order given.
   * Numbers past the last page are skipped.
   *
   * @default Every page
   */
  pages?: number[]
}

/**
 * Whether PDF.js takes its Node.js code paths, by PDF.js' own rule: a
 * `process` object outside of NW.js and Electron renderers. It decides between
 * PDF.js' Node.js and DOM factories for canvases, fonts, and CMaps.
 */
// eslint-disable-next-line node/prefer-global/process
export const isNode: boolean = isNodeProcess(globalThis.process as NodeProcess | undefined)

/**
 * Creates a `PDFDocumentProxy` from a document source, with `useSystemFonts:
 * true`. In Node.js with `pdfjs-dist` installed, it uses that package's
 * standard fonts instead of system fonts and its packed CMaps. A PDF.js build
 * other than the serverless one also gets that package's image decoders.
 */
export async function getDocumentProxy(
  source: DocumentSource,
  options: DocumentInitParameters = {},
): Promise<PDFDocumentProxy> {
  const { getDocument } = await getResolvedPDFJS()
  const parameters = { ...(await toDocumentParameters(source)), ...options }

  // PDF.js rejects a Node.js `Buffer`, although it is a `Uint8Array`.
  // eslint-disable-next-line node/prefer-global/buffer -- Browsers have no `node:buffer` to import.
  if (globalThis.Buffer?.isBuffer(parameters.data)) {
    const { buffer, byteOffset, byteLength } = parameters.data
    parameters.data = new Uint8Array(buffer, byteOffset, byteLength)
  }

  if (isDetached(parameters.data)) {
    throw new Error(
      'PDF.js took ownership of this binary data in an earlier call. Pass a copy, or run several methods on one document proxy from `getDocumentProxy`.',
    )
  }

  let nodeDefaults: Partial<DocumentInitParameters> = {}
  if (isNode) {
    try {
      // PDF.js reads these with `fs.readFile`, which takes strings as paths,
      // not as `file:` URLs. PDF.js also appends file names without a separator
      // and rejects a value without a trailing `/` – a separator Windows accepts.
      // eslint-disable-next-line node/prefer-global/process
      const nodeProcess = globalThis.process
      const { dirname, join } = nodeProcess.getBuiltinModule('node:path')
      const { fileURLToPath } = nodeProcess.getBuiltinModule('node:url')
      const pdfjsDir = dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')))
      nodeDefaults = {
        useSystemFonts: false,
        standardFontDataUrl: `${join(pdfjsDir, 'standard_fonts')}/`,
        cMapUrl: `${join(pdfjsDir, 'cmaps')}/`,
        cMapPacked: true,
        wasmUrl: `${join(pdfjsDir, 'wasm')}/`,
      }
    } catch {
      // `pdfjs-dist` is not installed, so PDF.js gets no local font or CMap data.
    }
  }

  const loadingTask = getDocument({
    // See: https://github.com/mozilla/pdf.js/issues/4244#issuecomment-1479534301
    useSystemFonts: true,
    // Where the runtime forbids compiling WASM, as workerd does, PDF.js would
    // warn once per image decoder before falling back to its JS decoders.
    useWasm: canCompileWasm(),
    ...nodeDefaults,
    ...parameters,
  })

  try {
    return await loadingTask.promise
  } catch (error) {
    // A loading task that fails keeps its worker and the document data until destroyed.
    await loadingTask.destroy()
    throw error
  }
}

export async function withDocument<T>(
  source: DocumentSource | PDFDocumentProxy,
  operation: (pdf: PDFDocumentProxy) => Promise<T>,
  options?: DocumentInitParameters,
): Promise<T> {
  const pdf = isPDFDocumentProxy(source) ? source : await getDocumentProxy(source, options)

  try {
    return await operation(pdf)
  } finally {
    if (pdf !== source) await pdf.loadingTask.destroy()
  }
}

/**
 * Maps the selected pages one at a time, as fetching every page at once
 * multiplies peak memory without finishing sooner.
 */
export async function mapPages<T>(
  pdf: PDFDocumentProxy,
  pages: number[] | undefined,
  mapPage: (pageNumber: number) => Promise<T>,
): Promise<T[]> {
  const results: T[] = []

  for (const pageNumber of resolvePageNumbers(pdf, pages)) {
    results.push(await mapPage(pageNumber))
  }

  return results
}

/**
 * Sets the PDF.js build every other method uses. The build loads on first use,
 * so call this before any other method. Without it, the serverless build is
 * used.
 *
 * @example
 * // In Node.js, the legacy build of `pdfjs-dist` (install it first)
 * import { definePDFJSModule } from 'unpdf'
 *
 * definePDFJSModule(() => import('pdfjs-dist/legacy/build/pdf.mjs'))
 */
export function definePDFJSModule(pdfjs: () => Promise<any>): void {
  pdfjsLoader = pdfjs
  resolvedModule = undefined
}

export function getResolvedPDFJS(): Promise<typeof PDFJS> {
  resolvedModule ??= loadPDFJS(pdfjsLoader).catch((error) => {
    // Let the next call retry instead of caching the failure.
    resolvedModule = undefined
    throw error
  })

  return resolvedModule
}

export function isPDFDocumentProxy(source: unknown): source is PDFDocumentProxy {
  return typeof source === 'object' && source !== null && '_pdfInfo' in source
}

export async function interopDefault<T>(
  m: T | Promise<T>,
): Promise<T extends { default: infer U } ? U : T> {
  const resolved = await m
  return (resolved as any).default || resolved
}

type NodeProcess = NodeJS.Process & { type?: string }

function isNodeProcess(nodeProcess: NodeProcess | undefined): boolean {
  return (
    typeof nodeProcess === 'object' &&
    `${nodeProcess}` === '[object process]' &&
    !nodeProcess.versions.nw &&
    !(nodeProcess.versions.electron && nodeProcess.type && nodeProcess.type !== 'browser')
  )
}

async function toDocumentParameters(source: DocumentSource): Promise<DocumentInitParameters> {
  if (source instanceof URL) {
    // The `fetch` of Node.js can't read a `file:` URL, and PDF.js can't read the
    // response streams of workerd.
    if (source.protocol === 'file:') {
      return { url: source }
    }

    const response = await fetch(source)
    if (!response.ok) {
      throw new Error(
        `Failed to fetch the PDF: the server responded with status ${response.status}.`,
      )
    }

    return { data: new Uint8Array(await response.arrayBuffer()) }
  }

  if (source instanceof Blob) {
    return { data: new Uint8Array(await source.arrayBuffer()) }
  }

  if (
    typeof source === 'string' ||
    Array.isArray(source) ||
    ArrayBuffer.isView(source) ||
    source instanceof ArrayBuffer
  ) {
    return { data: source as DocumentInitParameters['data'] }
  }

  return source
}

function isDetached(data: DocumentInitParameters['data']): boolean {
  const buffer = ArrayBuffer.isView(data) ? data.buffer : data
  return buffer instanceof ArrayBuffer && buffer.detached
}

function canCompileWasm(): boolean {
  if (isWasmCompilable === undefined) {
    try {
      // The smallest valid module: the magic number and version 1.
      // eslint-disable-next-line no-new -- Compiling is the probe.
      new WebAssembly.Module(new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]))
      isWasmCompilable = true
    } catch {
      isWasmCompilable = false
    }
  }

  return isWasmCompilable
}

function resolvePageNumbers(pdf: PDFDocumentProxy, pages?: number[]): number[] {
  if (!pages) return Array.from({ length: pdf.numPages }, (_, index) => index + 1)

  for (const pageNumber of pages) {
    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
      throw new Error(`Invalid page number ${pageNumber}. Must be an integer from 1.`)
    }
  }

  return pages.filter((pageNumber) => pageNumber <= pdf.numPages)
}

async function loadPDFJS(loader?: () => Promise<any>): Promise<typeof PDFJS> {
  try {
    const pdfjs = await interopDefault(loader ? loader() : import('unpdf/pdfjs'))
    // After the import, so the legacy `pdfjs-dist` build installs the `DOMMatrix`
    // of `@napi-rs/canvas` first. Without a `DOMMatrix`, the worker still needs a
    // stub for Type 3 glyphs.
    polyfillDOMMatrix()
    return pdfjs
  } catch (error) {
    throw new Error(`PDF.js could not be resolved: ${error}`, { cause: error })
  }
}
