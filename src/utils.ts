import type { DocumentInitParameters, PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api'
import type * as PDFJS from 'pdfjs-dist/types/src/pdf'
import type { ViewerExport } from './pdfjs-serverless/viewer-exports'
import { polyfillDOMMatrix } from './_internal/dommatrix-polyfill'

/** The PDF.js API every build offers, the serverless one included. */
type PDFJSModule = Omit<typeof PDFJS, ViewerExport>

let pdfjsLoader: (() => Promise<any>) | undefined
let resolvedModule: Promise<PDFJSModule> | undefined
let isWasmCompilable: boolean | undefined

/**
 * Whether PDF.js takes its Node.js code paths, by PDF.js' own rule: a
 * `process` object outside of NW.js and Electron renderers. It decides between
 * PDF.js' Node.js and DOM factories for canvases, fonts, and CMaps.
 */
// eslint-disable-next-line node/prefer-global/process
export const isNode: boolean = isNodeProcess(globalThis.process as NodeProcess | undefined)

/**
 * Creates a `PDFDocumentProxy` from binary PDF data, with `useSystemFonts:
 * true`. In Node.js with `pdfjs-dist` installed, it uses that package's
 * standard fonts instead of system fonts and its packed CMaps. A PDF.js build
 * other than the serverless one also gets that package's image decoders.
 */
export async function getDocumentProxy(
  data: DocumentInitParameters['data'],
  options: DocumentInitParameters = {},
): Promise<PDFDocumentProxy> {
  const { getDocument } = await getResolvedPDFJS()

  // PDF.js rejects a Node.js `Buffer`, although it is a `Uint8Array`.
  // eslint-disable-next-line node/prefer-global/buffer -- Browsers have no `node:buffer` to import.
  if (globalThis.Buffer?.isBuffer(data))
    data = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)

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

  const pdf = await getDocument({
    data,
    // See: https://github.com/mozilla/pdf.js/issues/4244#issuecomment-1479534301
    useSystemFonts: true,
    // Where the runtime forbids compiling WASM, as workerd does, PDF.js would
    // warn once per image decoder before falling back to its JS decoders.
    useWasm: canCompileWasm(),
    ...nodeDefaults,
    ...options,
  }).promise

  return pdf
}

/**
 * Runs an operation on a `PDFDocumentProxy` resolved from either binary data
 * or an existing proxy. Documents created here are destroyed once the
 * operation settles – caller-supplied proxies keep their lifecycle with the
 * caller.
 */
export async function withDocument<T>(
  data: DocumentInitParameters['data'] | PDFDocumentProxy,
  operation: (pdf: PDFDocumentProxy) => Promise<T>,
  options?: DocumentInitParameters,
): Promise<T> {
  const pdf = isPDFDocumentProxy(data) ? data : await getDocumentProxy(data, options)

  try {
    return await operation(pdf)
  } finally {
    if (pdf !== data) await pdf.loadingTask.destroy()
  }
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

export function getResolvedPDFJS(): Promise<PDFJSModule> {
  resolvedModule ??= loadPDFJS(pdfjsLoader).catch((error) => {
    // Let the next call retry instead of caching the failure.
    resolvedModule = undefined
    throw error
  })

  return resolvedModule
}

export function isPDFDocumentProxy(data: unknown): data is PDFDocumentProxy {
  return typeof data === 'object' && data !== null && '_pdfInfo' in data
}

export async function interopDefault<T>(
  m: T | Promise<T>,
): Promise<T extends { default: infer U } ? U : T> {
  const resolved = await m
  return (resolved as any).default || resolved
}

async function loadPDFJS(loader?: () => Promise<any>): Promise<PDFJSModule> {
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

type NodeProcess = NodeJS.Process & { type?: string }

function isNodeProcess(nodeProcess: NodeProcess | undefined): boolean {
  return (
    typeof nodeProcess === 'object' &&
    `${nodeProcess}` === '[object process]' &&
    !nodeProcess.versions.nw &&
    !(nodeProcess.versions.electron && nodeProcess.type && nodeProcess.type !== 'browser')
  )
}
