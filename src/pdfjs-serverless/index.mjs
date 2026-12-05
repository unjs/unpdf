import './mocks.mjs'
import './polyfills.mjs'
// Sets `globalThis.pdfjsWorker`, which PDF.js takes as the worker of its main-thread fallback.
import 'pdfjs/pdf.worker.js'

export * from 'pdfjs/pdf.js'
