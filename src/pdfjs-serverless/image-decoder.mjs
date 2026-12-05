// `registerImageDecoders` sets the loader under this symbol; until it runs,
// PDF.js skips the images that need a decoder, with warnings.
export function loadImageDecoder(fileName) {
  const loader = globalThis[Symbol.for('unpdf.loadImageDecoder')]
  if (!loader) {
    throw new Error(
      `No image decoder registered for ${fileName}: call registerImageDecoders() from unpdf first`,
    )
  }
  return loader(fileName)
}
