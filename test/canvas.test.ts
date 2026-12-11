import type { CanvasAndContext, PDFCanvasFactory } from '../src/_internal/canvas'
import { describe, expect, it } from 'vitest'
import { limitCanvasPixels } from '../src/_internal/canvas'

describe('limitCanvasPixels', () => {
  it('releases a canvas that PDF.js destroys through a new wrapper of it', () => {
    const factory = createFakeFactory()
    limitCanvasPixels(factory, 100)

    const { canvas, context } = factory.create(10, 10)
    factory.destroy({ canvas, context })

    expect(() => factory.create(10, 10)).not.toThrow()
  })

  it('releases the old size of a canvas that reset resizes', () => {
    const factory = createFakeFactory()
    limitCanvasPixels(factory, 100)

    factory.reset!(factory.create(10, 10), 5, 10)

    expect(() => factory.create(5, 10)).not.toThrow()
  })

  it('forgets the canvases of a render that ends without destroying them', () => {
    const factory = createFakeFactory()
    const endLimit = limitCanvasPixels(factory, 100)
    factory.create(10, 10)
    endLimit()

    limitCanvasPixels(factory, 100)

    expect(() => factory.create(10, 10)).not.toThrow()
  })

  it('pools the caps of renders running at once', () => {
    const factory = createFakeFactory()
    limitCanvasPixels(factory, 100)
    limitCanvasPixels(factory, 100)

    expect(() => factory.create(15, 10)).not.toThrow()
  })

  it('keeps the caps of running renders after a render with an Infinity cap ends', () => {
    const factory = createFakeFactory()
    limitCanvasPixels(factory, 100)
    const endUnlimited = limitCanvasPixels(factory, Infinity)
    limitCanvasPixels(factory, 50)
    endUnlimited()

    expect(() => factory.create(15, 10)).not.toThrow()
    expect(() => factory.create(1, 1)).toThrow('canvas pixels at once')
  })
})

function createFakeFactory(): PDFCanvasFactory {
  return {
    create: () => ({ canvas: {}, context: {} }) as CanvasAndContext,
    reset: () => {},
    destroy: () => {},
  }
}
