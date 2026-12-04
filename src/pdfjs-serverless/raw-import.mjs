import { loadImageDecoder } from './image-decoder.mjs'

// PDF.js prefixes the file name with `wasmUrl`, which may be `null`.
const JS_DECODER_PATTERN = /(?:jbig2|openjpeg)_nowasm_fallback\.js$/

/**
 * Takes the place of the `import()` PDF.js reserves for modules it loads at
 * runtime: the worker, which the bundle inlines, and the JS image decoders.
 */
export async function rawImport(specifier) {
  const [fileName] = JS_DECODER_PATTERN.exec(specifier) ?? []
  if (!fileName) throw new Error(`The serverless PDF.js build cannot import ${specifier}`)
  return { default: await loadImageDecoder(fileName) }
}
