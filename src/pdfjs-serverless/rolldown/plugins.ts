import type { OutputBundle, OutputChunk, Plugin } from 'rolldown'
import { fileURLToPath } from 'node:url'
import { viewerExports } from '../viewer-exports'
import { createDirPattern, toPosixPath, withInjections } from './utils'

// Anchors match verbatim, so multi-line anchors carry the exact indentation of
// the PDF.js source.
const patches: Record<string, string> = {
  // PDF.js passes `Module.instantiateWasm` to its Emscripten decoders, so its
  // Babel preprocessor takes the guard as always true. That drops the fallback
  // locating the WASM file through `new URL(..., import.meta.url)`.
  'var instantiateWasm=Module["instantiateWasm"];if(instantiateWasm){':
    'var instantiateWasm=Module["instantiateWasm"];if(true){',
  // Silence the "Setting up fake worker." warning: the inlined worker always
  // runs on the main thread.
  'static #isWorkerDisabled = false;': 'static #isWorkerDisabled = true;',
  // Keep the registered loader when the worker fetches the WASM decoders itself,
  // which `binary-data-factory.mjs` cannot reach.
  // eslint-disable-next-line no-template-curly-in-string
  'this.#buffer = await fetchBinaryData(\n          `${WasmImage.#wasmUrl}${this._filename}`\n        );':
    'this.#buffer = await unpdfLoadImageDecoder(this._filename);',
  // Forget a decoder that failed to load while no loader was registered at the
  // attempt's start, so images decoded after registration don't wait for the
  // next `cleanup` to get it. A newer module promise, or a failure from a loader
  // registered before the attempt, stays cached.
  'this.#modulePromise = Promise.race([\n        promise,\n        ImageDecoder({\n          warn,\n          instantiateWasm: this.#instantiateWasm.bind(this, resolve),\n        }),\n      ]);': `{ const hasLoader = Boolean(globalThis[Symbol.for("unpdf.loadImageDecoder")]); const modulePromise = Promise.race([promise, ImageDecoder({ warn, instantiateWasm: this.#instantiateWasm.bind(this, resolve) })]).then(module => { if (!module && !hasLoader && this.#modulePromise === modulePromise) this.#modulePromise = null; return module; }); this.#modulePromise = modulePromise; }`,
  // PDF.js scales JPEG 2000 images down to the largest canvas the runtime can
  // create. Without an `OffscreenCanvas`, keep only PDF.js' 1 GiB decoder budget.
  // A Cloudflare Worker has 128 MB of memory, and decoding takes over 12 bytes
  // per color pixel.
  'return this.getReducePower(width, height, 2 ** 30 / (componentsCount * 4));':
    'const maxArea = 2 ** 30 / (componentsCount * 4); if (FeatureTest.isOffscreenCanvasSupported) return this.getReducePower(width, height, maxArea); return Math.max(0, Math.ceil(Math.log2(Math.sqrt((width * height) / (navigator.userAgent === "Cloudflare-Workers" ? 2048 ** 2 : maxArea)))));',
  // Route the `Uint8Array` method calls to the ponyfills `routeToPonyfills` injects.
  'data.toBase64()': 'unpdfToBase64(data)',
  'hashOriginal.toHex(),\n      hashModified?.toHex() ?? null,':
    'unpdfToHex(hashOriginal), hashModified ? unpdfToHex(hashModified) : null,',
}

// Each edit cuts a reference from the code the bundle keeps to the viewer
// layers, which would keep them in the bundle after their exports are gone.
const viewerEdits: [pattern: RegExp, replacement: string][] = [
  // Exposes a highlight drawer to PDF.js' own tests.
  [/globalThis\._pdfjsTestingUtils = \{[^}]*\};/, ''],
  // Clears the caches of text layers no one can create.
  [/TextLayer\.cleanup\(\);/g, ''],
  // Only the editor UI manager puts editors into the annotation storage.
  [/\b[\w.]+ instanceof AnnotationEditor\b/g, 'false'],
]

// `keepNames` keeps every class and function name, whether the minifier emits a
// declaration or an assignment. PDF.js exports neither the editors' base class
// `AnnotationEditor` nor the `HighlightOutliner` it hands its tests.
const VIEWER_NAME_PATTERN = new RegExp(
  `\\b(${[...viewerExports, 'AnnotationEditor', 'HighlightOutliner'].join('|')})\\b`,
)

// The check `gulpfile.mjs` runs on its own bundles: consumer bundlers resolve
// this pattern statically and fail on the missing file.
const IMPORT_META_URL_PATTERN = /new URL\([^,)]*,\s*import\.meta\.url/

const imageDecoderPath = fileURLToPath(new URL('../image-decoder.mjs', import.meta.url))
const ponyfillsPath = fileURLToPath(new URL('../ponyfills.mjs', import.meta.url))

const ponyfillInjections: Record<string, [string, string]> = {
  'Math.sumPrecise': [ponyfillsPath, 'sumPrecise'],
  'Uint8Array.fromBase64': [ponyfillsPath, 'fromBase64'],
  unpdfToBase64: [ponyfillsPath, 'toBase64'],
  unpdfToHex: [ponyfillsPath, 'toHex'],
}

const ponyfilledStatics = Object.keys(ponyfillInjections)
  .filter((key) => key.includes('.'))
  .map((key) => key.replaceAll('.', '\\.'))
const ponyfilledMethods = Object.entries(ponyfillInjections)
  .filter(([key]) => !key.includes('.'))
  .map(([, [, exportName]]) => exportName)
const UNROUTED_BUILTIN_PATTERN = new RegExp(
  `\\.(${ponyfilledMethods.join('|')})\\b|\\b(${ponyfilledStatics.join('|')})\\b`,
)

/**
 * Applies the PDF.js source patches as raw literal substitutions and asserts
 * that every anchor matched at least once. A missed anchor means the upstream
 * PDF.js source drifted, so the build fails loudly instead of silently
 * shipping an unpatched bundle, as it does on a leftover `import.meta.url`.
 */
export function patchPDFJSSource(pdfjsDir: string): Plugin {
  const hitCounts = new Map<string, number>(Object.keys(patches).map((anchor) => [anchor, 0]))

  return {
    name: 'pdfjs-serverless:patch-source',
    options(inputOptions) {
      return withInjections(inputOptions, {
        unpdfLoadImageDecoder: [imageDecoderPath, 'loadImageDecoder'],
      })
    },
    transform: {
      filter: { id: createDirPattern(pdfjsDir), code: Object.keys(patches) },
      handler(code) {
        let patchedCode = code
        for (const [anchor, replacement] of Object.entries(patches)) {
          const occurrences = code.split(anchor).length - 1
          if (occurrences === 0) continue

          hitCounts.set(anchor, hitCounts.get(anchor)! + occurrences)
          patchedCode = patchedCode.replaceAll(anchor, replacement)
        }

        return { code: patchedCode, map: null }
      },
    },
    // Throwing after an earlier error would replace it.
    buildEnd(error) {
      if (error) return

      const missedAnchors = [...hitCounts]
        .filter(([, count]) => count === 0)
        .map(([anchor]) => anchor)

      if (missedAnchors.length > 0) {
        throw new Error(
          `[pdfjs-serverless] The following source anchors never matched, ` +
            `so the PDF.js source has likely drifted:\n${missedAnchors
              .map((anchor) => `  - ${JSON.stringify(anchor)}`)
              .join('\n')}`,
        )
      }
    },
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk' && IMPORT_META_URL_PATTERN.test(output.code))
          throw new Error(
            `[pdfjs-serverless] ${output.fileName} uses new URL(..., import.meta.url).`,
          )
      }
    },
  }
}

/**
 * Points PDF.js' calls to built-ins that not every runtime has at the
 * ponyfills in `ponyfills.mjs`. Static members are injected wherever they
 * appear, method calls are rewritten by the source patches, and a leftover
 * member access fails the build.
 */
export function routeToPonyfills(): Plugin {
  return {
    name: 'pdfjs-serverless:route-to-ponyfills',
    options(inputOptions) {
      return withInjections(inputOptions, ponyfillInjections)
    },
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue

        const match = UNROUTED_BUILTIN_PATTERN.exec(output.code)
        if (match) {
          const excerpt = output.code.slice(Math.max(0, match.index - 80), match.index + 80)
          throw new Error(
            `[pdfjs-serverless] ${output.fileName} still references \`${match[1] ?? match[2]}\`, so PDF.js has ` +
              `likely added a call site no patch or injection routes to \`ponyfills.mjs\`:\n  ${excerpt}`,
          )
        }
      }
    },
  }
}

export function dropViewer(pdfjsSourceDir: string): Plugin {
  const entryPath = `${toPosixPath(pdfjsSourceDir)}/pdf.js`

  return {
    name: 'pdfjs-serverless:drop-viewer',
    transform: {
      filter: { id: createDirPattern(pdfjsSourceDir) },
      handler(code, id) {
        let patchedCode = toPosixPath(id) === entryPath ? withoutViewerNames(code) : code
        for (const [pattern, replacement] of viewerEdits)
          patchedCode = patchedCode.replace(pattern, replacement)

        return patchedCode === code ? null : { code: patchedCode, map: null }
      },
    },
    generateBundle(_options, bundle) {
      const match = VIEWER_NAME_PATTERN.exec(findEntryChunk(bundle).code)
      if (match) {
        throw new Error(
          `[pdfjs-serverless] The bundle still holds the viewer's \`${match[1]}\`, ` +
            `so PDF.js has likely added a tie to its viewer layers that \`viewerEdits\` does not cut.`,
        )
      }
    },
  }
}

/** The `pdfjsLib` global mirrors the export list, so it would keep the viewer alive too. */
function withoutViewerNames(code: string): string {
  const exportPattern = /^export \{([^}]+)\};$/m
  const globalPattern = /^globalThis\.pdfjsLib = \{([^}]+)\};$/m
  const splitNames = (list: string) =>
    list
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)
  const isViewerName = (name: string) => (viewerExports as readonly string[]).includes(name)
  return code
    .replace(
      exportPattern,
      (_, names: string) =>
        `export { ${splitNames(names)
          .filter((name) => !isViewerName(name))
          .join(', ')} };`,
    )
    .replace(globalPattern, (_, members: string) => {
      const keptMembers = splitNames(members).filter(
        (member) => !isViewerName(member.split(':')[0]!.trim()),
      )
      return `globalThis.pdfjsLib = { ${keptMembers.join(', ')} };`
    })
}

function findEntryChunk(bundle: OutputBundle): OutputChunk {
  const entryChunk = Object.values(bundle).find(
    (output): output is OutputChunk =>
      output.type === 'chunk' && output.isEntry && output.name === 'pdfjs',
  )
  if (!entryChunk) throw new Error(`[pdfjs-serverless] The bundle has no \`pdfjs\` entry chunk.`)

  return entryChunk
}
