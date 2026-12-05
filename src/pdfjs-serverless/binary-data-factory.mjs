import { DOMBinaryDataFactory as PDFJSBinaryDataFactory } from 'pdfjs/display/binary_data_factory.js'
import { loadImageDecoder } from './image-decoder.mjs'

export class DOMBinaryDataFactory extends PDFJSBinaryDataFactory {
  async fetch(params) {
    if (params.kind === 'wasmUrl') return loadImageDecoder(params.filename)
    return super.fetch(params)
  }
}
