import type { PDFDocumentProxy, TextItem, TextStyle } from 'unpdf/pdfjs'
import type { DocumentSource, PageSelection } from './utils'
import { resolvePageNumbers, withDocument } from './utils'

export interface StructuredTextItem {
  str: string
  /** X position in PDF coordinate space (origin: bottom-left). */
  x: number
  /** Y position in PDF coordinate space (origin: bottom-left). */
  y: number
  /** Width in device space. */
  width: number
  /** Height in device space. */
  height: number
  /** Font size derived from the transformation matrix. */
  fontSize: number
  /** Font family, empty when unknown. */
  fontFamily: string
  dir: 'ltr' | 'rtl' | 'ttb'
  hasEOL: boolean
}

export async function extractTextItems(
  source: DocumentSource | PDFDocumentProxy,
  options: PageSelection = {},
): Promise<{ totalPages: number; items: StructuredTextItem[][] }> {
  return await withDocument(source, async (pdf) => {
    const items: StructuredTextItem[][] = []

    // Fetching every page at once multiplies peak memory without finishing sooner.
    for (const pageNumber of resolvePageNumbers(pdf, options.pages)) {
      items.push(await getPageTextItems(pdf, pageNumber))
    }

    return { totalPages: pdf.numPages, items }
  })
}

async function getPageTextItems(
  document: PDFDocumentProxy,
  pageNumber: number,
): Promise<StructuredTextItem[]> {
  const page = await document.getPage(pageNumber)
  const content = await page.getTextContent()
  const styles = content.styles as Record<string, TextStyle>

  return (content.items as TextItem[])
    .filter((item) => item.str != null)
    .map((item) => {
      const [_a, _b, c, d, e, f] = item.transform
      return {
        str: item.str,
        x: e,
        y: f,
        width: item.width,
        height: item.height,
        fontSize: Math.hypot(c, d),
        fontFamily: styles[item.fontName]?.fontFamily ?? '',
        dir: item.dir as StructuredTextItem['dir'],
        hasEOL: item.hasEOL,
      }
    })
}

export function extractText(
  source: DocumentSource | PDFDocumentProxy,
  options?: PageSelection & { mergePages?: false },
): Promise<{
  totalPages: number
  text: string[]
}>
export function extractText(
  source: DocumentSource | PDFDocumentProxy,
  options: PageSelection & { mergePages: true },
): Promise<{
  totalPages: number
  text: string
}>
export function extractText(
  source: DocumentSource | PDFDocumentProxy,
  options?: PageSelection & { mergePages?: boolean },
): Promise<{
  totalPages: number
  text: string | string[]
}>
export async function extractText(
  source: DocumentSource | PDFDocumentProxy,
  options: PageSelection & { mergePages?: boolean } = {},
) {
  const { mergePages = false } = options
  return await withDocument(source, async (pdf) => {
    const texts: string[] = []

    // Fetching every page at once multiplies peak memory without finishing sooner.
    for (const pageNumber of resolvePageNumbers(pdf, options.pages)) {
      texts.push(await getPageText(pdf, pageNumber))
    }

    return {
      totalPages: pdf.numPages,
      text: mergePages ? normalizeMergedText(texts) : texts,
    }
  })
}

async function getPageText(document: PDFDocumentProxy, pageNumber: number) {
  const page = await document.getPage(pageNumber)
  const content = await page.getTextContent()

  return (content.items as TextItem[])
    .filter((item) => item.str != null)
    .map((item) => item.str + (item.hasEOL ? '\n' : ''))
    .join('')
}

/**
 * Collapses whitespace without destroying the line structure: `hasEOL` and
 * page-join line breaks survive, but at most one blank line remains.
 */
function normalizeMergedText(texts: string[]) {
  return texts
    .join('\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
}
