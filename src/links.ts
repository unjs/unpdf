import type { PDFDocumentProxy } from 'unpdf/pdfjs'
import type { Bounds } from './_internal/operator-list'
import type { DocumentSource, PageSelection } from './utils'
import { resolveDestinationPageNumber } from './_internal/destination'
import { resolvePageNumbers, withDocument } from './utils'

export interface LinkItem {
  /** Target of an external link, `null` for a link within the document. */
  url: string | null
  /** Number of the page a link within the document leads to, `null` for an external link. */
  targetPageNumber: number | null
  bounds: Bounds
}

export async function extractLinks(
  source: DocumentSource | PDFDocumentProxy,
  options: PageSelection = {},
): Promise<{
  totalPages: number
  links: string[][]
}> {
  return await withDocument(source, async (pdf) => {
    const links: string[][] = []

    // Fetching every page at once multiplies peak memory without finishing sooner.
    for (const pageNumber of resolvePageNumbers(pdf, options.pages)) {
      links.push(await getPageLinks(pdf, pageNumber))
    }

    return { totalPages: pdf.numPages, links }
  })
}

/**
 * Extracts the link annotations of each page, leaving out links that lead
 * neither to a URL nor to a page of the document.
 */
export async function extractLinkItems(
  source: DocumentSource | PDFDocumentProxy,
  options: PageSelection = {},
): Promise<{
  totalPages: number
  links: LinkItem[][]
}> {
  return await withDocument(source, async (pdf) => {
    const links: LinkItem[][] = []

    // Fetching every page at once multiplies peak memory without finishing sooner.
    for (const pageNumber of resolvePageNumbers(pdf, options.pages)) {
      links.push(await getPageLinkItems(pdf, pageNumber))
    }

    return { totalPages: pdf.numPages, links }
  })
}

async function getPageLinks(document: PDFDocumentProxy, pageNumber: number) {
  const page = await document.getPage(pageNumber)
  const annotations = await page.getAnnotations()
  const links: string[] = []

  for (const annotation of annotations) {
    if (annotation.subtype === 'Link' && annotation.url) {
      links.push(annotation.url)
    }
  }

  return links
}

async function getPageLinkItems(document: PDFDocumentProxy, pageNumber: number) {
  const page = await document.getPage(pageNumber)
  const annotations = await page.getAnnotations()
  const links: LinkItem[] = []

  for (const annotation of annotations) {
    if (annotation.subtype !== 'Link') {
      continue
    }

    const url: string | null = annotation.url ?? null
    const targetPageNumber = url
      ? null
      : await resolveDestinationPageNumber(document, annotation.dest)
    if (!url && !targetPageNumber) {
      continue
    }

    const [left, bottom, right, top] = annotation.rect as [number, number, number, number]
    links.push({
      url,
      targetPageNumber,
      bounds: { x: left, y: bottom, width: right - left, height: top - bottom },
    })
  }

  return links
}
