import type * as PDFJS from 'pdfjs-dist/types/src/pdf'
import type * as ServerlessPDFJS from 'unpdf/pdfjs'
import type { ViewerExport } from '../src/pdfjs-serverless/viewer-exports'
import { version as installedPDFJSVersion } from 'pdfjs-dist/package.json'
import { afterAll, beforeAll, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { definePDFJSModule, getDocumentProxy, getResolvedPDFJS } from '../src/index'
import { getPDF, isWorkerd } from './utils'

describe('pdfjs resolution', () => {
  it('resolves the bundled build of the installed pdfjs-dist', async () => {
    const { version } = await getResolvedPDFJS()

    expect(version).toBe(installedPDFJSVersion)
  })

  it('leaves the viewer layers and their helpers out of the bundled build', async () => {
    const pdfjs = await getResolvedPDFJS()
    const viewerNames = [
      'AnnotationEditorLayer',
      'AnnotationEditorUIManager',
      'AnnotationLayer',
      'ColorPicker',
      'DOMSVGFactory',
      'DrawLayer',
      'SignatureExtractor',
      'TextLayer',
      'TextLayerImages',
      'TouchManager',
      'XfaLayer',
      'renderRichText',
      'setLayerDimensions',
    ]

    expect(viewerNames.filter((name) => name in pdfjs)).toEqual([])
  })

  // The node project shares globals across files, where the legacy `pdfjs-dist`
  // build sets a `pdfjsLib` of its own.
  it.runIf(isWorkerd)('mirrors every export on the pdfjsLib global', async () => {
    const pdfjs = await getResolvedPDFJS()
    const pdfjsLib = (globalThis as { pdfjsLib?: object }).pdfjsLib ?? {}

    expect(pdfjsLib).toEqual({ ...pdfjs })
  })

  it('defers loading a defined PDF.js module until first use', async () => {
    // @ts-expect-error: Dynamic import from package build.
    const loader = vi.fn(() => import('../dist/pdfjs'))
    definePDFJSModule(loader)

    expect(loader).not.toHaveBeenCalled()

    await Promise.all([getResolvedPDFJS(), getResolvedPDFJS()])
    await getResolvedPDFJS()
    expect(loader).toHaveBeenCalledOnce()
  })

  it('retries loading after a failed load', async () => {
    const loader = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network error'))
      // @ts-expect-error: Dynamic import from package build.
      .mockImplementation(() => import('../dist/pdfjs'))
    definePDFJSModule(loader)

    await expect(getResolvedPDFJS()).rejects.toThrow('PDF.js could not be resolved')
    await expect(getResolvedPDFJS()).resolves.toHaveProperty('version')
  })

  it('stubs DOMMatrix for a defined PDF.js module that leaves it unset', async () => {
    vi.stubGlobal('DOMMatrix', undefined)
    definePDFJSModule(async () => ({ version: 'custom' }))

    try {
      await getResolvedPDFJS()

      expect(typeof globalThis.DOMMatrix).toBe('function')
    } finally {
      vi.unstubAllGlobals()
      // @ts-expect-error: Dynamic import from package build.
      definePDFJSModule(() => import('../dist/pdfjs'))
    }
  })

  it.runIf(isWorkerd)(
    'leaves jbig2.wasm and openjpeg.wasm out of #pdfjs-decoders under the workerd condition',
    async () => {
      const { loadDecoder } = await import('#pdfjs-decoders')

      await expect(loadDecoder('jbig2.wasm')).rejects.toThrow('No bundled decoder for jbig2.wasm')
      await expect(loadDecoder('openjpeg.wasm')).rejects.toThrow(
        'No bundled decoder for openjpeg.wasm',
      )
    },
  )
})

describe('annotations', () => {
  // PDF.js tells the base `Annotation` class from its subclasses by class
  // name, so this fails once the minifier mangles class names.
  it('getAnnotations leaves out an invisible annotation of an unsupported subtype', async () => {
    const pdf = await getDocumentProxy(await getPDF('hidden-annotation.pdf'))
    const annotations = await (await pdf.getPage(1)).getAnnotations()

    expect(annotations.map((annotation) => annotation.subtype)).toEqual(['Square'])
    await pdf.loadingTask.destroy()
  })
})

describe('ponyfills', () => {
  const builtins = [
    [Uint8Array, 'fromBase64'],
    [Uint8Array.prototype, 'toBase64'],
    [Uint8Array.prototype, 'toHex'],
    [Math, 'sumPrecise'],
  ] as const
  const descriptors = builtins.map(([target, key]) => Object.getOwnPropertyDescriptor(target, key))
  const bytes = new Uint8Array([0, 251, 255, 254, 104, 105])
  let ponyfills: {
    fromBase64: (string: string) => Uint8Array
    toBase64: (bytes: Uint8Array) => string
    toHex: (bytes: Uint8Array) => string
    sumPrecise: (items: number[]) => number
  }

  // Each fresh module instance below evaluates without the built-ins, so the
  // fallbacks run instead of the natives.
  beforeAll(async () => {
    for (const [target, key] of builtins) Reflect.deleteProperty(target, key)
    // The fresh bundle instance would replace the worker the shared one runs on.
    vi.stubGlobal('pdfjsWorker', undefined)
    // @ts-expect-error: TypeScript cannot resolve the `?fallbacks` query.
    ponyfills = await import('../src/pdfjs-serverless/ponyfills.mjs?fallbacks')
  })

  afterAll(() => {
    vi.unstubAllGlobals()
    builtins.forEach(([target, key], index) => {
      if (descriptors[index]) Object.defineProperty(target, key, descriptors[index])
    })
  })

  it('toBase64 encodes [0, 251, 255, 254, 104, 105] as APv//mhp', () => {
    expect(ponyfills.toBase64(bytes)).toBe('APv//mhp')
  })

  it('fromBase64 decodes APv//mhp to [0, 251, 255, 254, 104, 105]', () => {
    expect(ponyfills.fromBase64('APv//mhp')).toEqual(bytes)
  })

  it('toHex encodes [0, 251, 255, 254, 104, 105] as 00fbfffe6869', () => {
    expect(ponyfills.toHex(bytes)).toBe('00fbfffe6869')
  })

  it('sumPrecise sums [1, 2.5, 3] to 6.5', () => {
    expect(ponyfills.sumPrecise([1, 2.5, 3])).toBe(6.5)
  })

  it('importing the bundle leaves Uint8Array.fromBase64, Uint8Array.prototype.toBase64, Uint8Array.prototype.toHex and Math.sumPrecise unset', async () => {
    // @ts-expect-error: Dynamic import from package build.
    await import('../dist/pdfjs.mjs?ponyfills')

    expect(builtins.map(([target, key]) => Object.hasOwn(target, key))).toEqual([
      false,
      false,
      false,
      false,
    ])
  })

  // PDF.js fingerprints every document through `toHex`.
  it.each([
    ['sample.pdf', ['f7d77b3d22b9f92829d49ff5d78b8f28', null], undefined],
    [
      'sample.pdf with a changed second ID',
      ['f7d77b3d22b9f92829d49ff5d78b8f28', '00112233445566778899aabbccddeeff'],
      '00112233445566778899AABBCCDDEEFF',
    ],
  ] as const)('getDocument fingerprints %s as %j', async (_name, fingerprints, secondID) => {
    // @ts-expect-error: Dynamic import from package build.
    const { getDocument } = await import('../dist/pdfjs.mjs?ponyfills')
    const data = await getPDF('sample.pdf')

    const pdf = await getDocument({ data: secondID ? withSecondID(data, secondID) : data }).promise
    expect(pdf.fingerprints).toEqual(fingerprints)
    await pdf.loadingTask.destroy()
  })
})

/** Overwrites the second trailer ID in place, so the cross-reference offsets stay valid. */
function withSecondID(pdf: Uint8Array, hexID: string): Uint8Array {
  const copy = pdf.slice()
  const text = new TextDecoder('latin1').decode(copy)
  const idStart = text.indexOf('<', text.indexOf('>', text.indexOf('/ID')))
  copy.set(new TextEncoder().encode(hexID), idStart + 1)
  return copy
}

describe('unpdf/pdfjs', () => {
  it('declares every PDF.js export but the viewer layers', () => {
    type ServerlessExport = keyof typeof ServerlessPDFJS

    expectTypeOf<
      Exclude<keyof typeof PDFJS, ServerlessExport | ViewerExport>
    >().toEqualTypeOf<never>()
    expectTypeOf<Extract<ServerlessExport, ViewerExport>>().toEqualTypeOf<never>()
  })
})
