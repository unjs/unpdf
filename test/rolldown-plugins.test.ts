import { describe, expect, it } from 'vitest'
import { isWorkerd } from './utils'

type BuildEnd = (this: unknown, error?: Error) => void

// The build plugins run in Node.js only.
describe.skipIf(isWorkerd)('patchPDFJSSource', () => {
  it('reports unmatched anchors after a build that saw no PDF.js source', async () => {
    const { patchPDFJSSource } = await import('../src/pdfjs-serverless/rolldown/plugins')
    const buildEnd = patchPDFJSSource('/pdfjs').buildEnd as BuildEnd

    expect(() => buildEnd.call({})).toThrow(/never matched/)
  })

  it('leaves an earlier build error to surface', async () => {
    const { patchPDFJSSource } = await import('../src/pdfjs-serverless/rolldown/plugins')
    const buildEnd = patchPDFJSSource('/pdfjs').buildEnd as BuildEnd

    expect(() => buildEnd.call({}, new Error('Build failed'))).not.toThrow()
  })
})
