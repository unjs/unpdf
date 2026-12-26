// Inlined by the `?bytes` plugin, since workerd can't read the fixtures from the host file system.
import annotationImagePDF from './fixtures/annotation-image.pdf?bytes'
import attachmentsPDF from './fixtures/attachments.pdf?bytes'
import cjkPredefinedCMapPDF from './fixtures/cjk-predefined-cmap.pdf?bytes'
import documentPDF from './fixtures/document.pdf?bytes'
import encryptedPDF from './fixtures/encrypted.pdf?bytes'
import formPDF from './fixtures/form.pdf?bytes'
import hiddenAnnotationPDF from './fixtures/hidden-annotation.pdf?bytes'
import imageDecodersPDF from './fixtures/image-decoders.pdf?bytes'
import imagesPDF from './fixtures/images.pdf?bytes'
import largeJPEG2000PDF from './fixtures/large-jpeg2000.pdf?bytes'
import outlinePDF from './fixtures/outline.pdf?bytes'
import pdflatexImagePDF from './fixtures/pdflatex-image.pdf?bytes'
import samplePDF from './fixtures/sample.pdf?bytes'
import scan600DPIPDF from './fixtures/scan-600-dpi.pdf?bytes'
import scannedPagesPDF from './fixtures/scanned-pages.pdf?bytes'
import standardFontPDF from './fixtures/standard-font.pdf?bytes'
import tilingPatternPDF from './fixtures/tiling-pattern.pdf?bytes'
import transparencyPDF from './fixtures/transparency.pdf?bytes'
import unpaintedImagesPDF from './fixtures/unpainted-images.pdf?bytes'

type FixtureName =
  | 'annotation-image.pdf'
  | 'attachments.pdf'
  | 'cjk-predefined-cmap.pdf'
  | 'document.pdf'
  | 'encrypted.pdf'
  | 'form.pdf'
  | 'hidden-annotation.pdf'
  | 'image-decoders.pdf'
  | 'images.pdf'
  | 'large-jpeg2000.pdf'
  | 'outline.pdf'
  | 'pdflatex-image.pdf'
  | 'sample.pdf'
  | 'scan-600-dpi.pdf'
  | 'scanned-pages.pdf'
  | 'standard-font.pdf'
  | 'tiling-pattern.pdf'
  | 'transparency.pdf'
  | 'unpainted-images.pdf'

const fixtures: Record<FixtureName, Uint8Array> = {
  'annotation-image.pdf': annotationImagePDF,
  'attachments.pdf': attachmentsPDF,
  'cjk-predefined-cmap.pdf': cjkPredefinedCMapPDF,
  'document.pdf': documentPDF,
  'encrypted.pdf': encryptedPDF,
  'form.pdf': formPDF,
  'hidden-annotation.pdf': hiddenAnnotationPDF,
  'image-decoders.pdf': imageDecodersPDF,
  'images.pdf': imagesPDF,
  'large-jpeg2000.pdf': largeJPEG2000PDF,
  'outline.pdf': outlinePDF,
  'pdflatex-image.pdf': pdflatexImagePDF,
  'sample.pdf': samplePDF,
  'scan-600-dpi.pdf': scan600DPIPDF,
  'scanned-pages.pdf': scannedPagesPDF,
  'standard-font.pdf': standardFontPDF,
  'tiling-pattern.pdf': tilingPatternPDF,
  'transparency.pdf': transparencyPDF,
  'unpainted-images.pdf': unpaintedImagesPDF,
}

export async function getPDF(filename: FixtureName = 'sample.pdf'): Promise<Uint8Array> {
  // PDF.js takes ownership of the buffer it parses, so hand out a copy.
  return fixtures[filename].slice()
}

export const isWorkerd: boolean = globalThis.navigator?.userAgent === 'Cloudflare-Workers'
