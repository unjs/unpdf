import type { RolldownOptions } from 'rolldown'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { defineConfig } from 'rolldown'
import {
  assertRuntimePatchesFirst,
  dropViewer,
  patchPDFJSSource,
  routeToPonyfills,
} from './src/pdfjs-serverless/rolldown/plugins'
import { preprocessPDFJS } from './src/pdfjs-serverless/rolldown/preprocess'

if (!existsSync('vendor/pdf.js/src'))
  throw new Error('No PDF.js checkout in vendor/pdf.js – `pnpm run build:pdfjs` fetches it.')
// Real path, since Rolldown identifies modules by it.
const pdfjsDir = realpathSync('vendor/pdf.js')
const pdfjsSourceDir = join(pdfjsDir, 'src')
const serverlessDir = resolve('src/pdfjs-serverless')
const { version, commit } = readPDFJSBuild()

const config: RolldownOptions = defineConfig({
  input: {
    pdfjs: 'src/pdfjs-serverless/index.mjs',
    'pdfjs-decoders': 'src/pdfjs-serverless/decoders/default.mjs',
    'pdfjs-decoders-workerd': 'src/pdfjs-serverless/decoders/workerd.mjs',
  },
  resolve: {
    alias: {
      'pdfjs-external': join(pdfjsDir, 'external'),
      // The aliases of the `generic` target in PDF.js' `gulpfile.mjs`.
      pdfjs: pdfjsSourceDir,
      'display-binary_data_factory': join(serverlessDir, 'binary-data-factory.mjs'),
      'display-network_stream': join(pdfjsSourceDir, 'display/network_stream.js'),
      'display-node_utils': join(serverlessDir, 'node-utils.mjs'),
    },
  },
  // An unresolved import would become an external one.
  onLog(level, log, defaultHandler) {
    if (log.code === 'UNRESOLVED_IMPORT') defaultHandler('error', log)
    else defaultHandler(level, log)
  },
  // The mock and polyfill modules and the worker are imported only for their side
  // effects, which unpdf's root `"sideEffects": false` drops – the worker's only
  // without PDF.js' own `package.json`. Only an explicit rule outranks the
  // manifest – a blanket `moduleSideEffects: true` does not – and the first
  // matching rule wins.
  treeshake: {
    moduleSideEffects: [
      { test: /[\\/]src[\\/]pdfjs-serverless[\\/]/, sideEffects: true },
      // The editor modules only declare, but Rolldown counts their classes'
      // static fields as side effects, which would keep the editors after
      // `dropViewer` removed their exports.
      { test: /[\\/]src[\\/]display[\\/]editor[\\/]/, sideEffects: false },
      { test: /[\\/]vendor[\\/]pdf\.js[\\/]/, sideEffects: true },
    ],
  },
  moduleTypes: {
    '.wasm': 'binary',
  },
  output: {
    dir: 'dist',
    entryFileNames: '[name].mjs',
    chunkFileNames: 'pdfjs-[name].mjs',
    format: 'esm',
    sourcemap: false,
    // PDF.js reads function and class names at runtime.
    minify: {
      compress: {
        target: 'es2022',
        keepNames: { function: true, class: true },
      },
      mangle: {
        keepNames: { function: true, class: true },
      },
      codegen: {
        legalComments: 'none',
      },
    },
  },
  plugins: [
    preprocessPDFJS({
      pdfjsDir,
      // The `generic` target of PDF.js' `gulpfile.mjs`.
      defines: {
        SKIP_BABEL: true,
        WORKER_THREAD: false,
        TESTING: false,
        COVERAGE: false,
        INTERNAL_EVT: randomUUID(),
        GENERIC: true,
        MOZCENTRAL: false,
        GECKOVIEW: false,
        CHROME: false,
        MINIFIED: false,
        COMPONENTS: false,
        LIB: false,
        IMAGE_DECODERS: false,
        INTERNAL_VIEWER: false,
        BUNDLE_VERSION: version,
        BUNDLE_BUILD: commit,
      },
      rawImportModule: join(serverlessDir, 'raw-import.mjs'),
    }),
    patchPDFJSSource(pdfjsDir),
    dropViewer(pdfjsSourceDir),
    routeToPonyfills(),
    assertRuntimePatchesFirst(pdfjsSourceDir),
  ],
})

export default config

// PDF.js derives its version from the commit count since `pdfjs.config`'s
// base commit, which the shallow checkout lacks.
function readPDFJSBuild() {
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', pdfjsDir, ...args], { encoding: 'utf8' }).trim()
  return {
    version: git('describe', '--tags', '--exact-match').replace(/^v/, ''),
    commit: git('rev-parse', '--short=9', 'HEAD'),
  }
}
