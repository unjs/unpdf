import { BaseCanvasFactory } from 'pdfjs/display/canvas_factory.js'
import { BaseFilterFactory } from 'pdfjs/display/filter_factory.js'
import { DOMBinaryDataFactory } from './binary-data-factory.mjs'

// Replaces PDF.js' `display/node_utils.js`, which warns at import to use the
// legacy build and requires `@napi-rs/canvas` on its own.

export class NodeFilterFactory extends BaseFilterFactory {}

/**
 * Creates the intermediate canvases (soft masks, transparency groups, tiling
 * patterns) with the module `resolveCanvasModule` shares.
 */
export class NodeCanvasFactory extends BaseCanvasFactory {
  _createCanvas(width, height) {
    const canvasModule = globalThis[Symbol.for('unpdf.canvasModule')]
    if (!canvasModule) throw new Error('@napi-rs/canvas is not available in this environment')
    return canvasModule.createCanvas(width, height)
  }
}

/** Reads the standard fonts and CMaps from file paths. */
export class NodeBinaryDataFactory extends DOMBinaryDataFactory {
  async _fetch(url) {
    // eslint-disable-next-line node/prefer-global/process -- Browsers have no `node:process` to import.
    const fsp = globalThis.process.getBuiltinModule('node:fs/promises')
    return new Uint8Array(await fsp.readFile(url))
  }
}
