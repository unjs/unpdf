import { createDecoderLoader } from './loader.mjs'

// The files PDF.js would fetch from `wasmUrl`, bundled as lazy chunks so they
// load without `pdfjs-dist` installed.
export const loadDecoder = createDecoderLoader({
  'jbig2.wasm': () => import('pdfjs-external/jbig2/jbig2.wasm'),
  'jbig2_nowasm_fallback.js': () => import('pdfjs-external/jbig2/jbig2_nowasm_fallback.js'),
  'openjpeg.wasm': () => import('pdfjs-external/openjpeg/openjpeg.wasm'),
  'openjpeg_nowasm_fallback.js': () =>
    import('pdfjs-external/openjpeg/openjpeg_nowasm_fallback.js'),
})
