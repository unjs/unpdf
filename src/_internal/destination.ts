import type { PDFDocumentProxy } from 'unpdf/pdfjs'

export async function resolveDestinationPageNumber(
  pdf: PDFDocumentProxy,
  destination: string | unknown[] | null | undefined,
): Promise<number | null> {
  const explicitDestination =
    typeof destination === 'string' ? await pdf.getDestination(destination) : destination
  const pageReference = explicitDestination?.[0]
  let pageIndex: number

  if (typeof pageReference === 'number') {
    pageIndex = pageReference
  } else if (typeof pageReference === 'object' && pageReference !== null) {
    try {
      pageIndex = await pdf.getPageIndex(
        pageReference as Parameters<PDFDocumentProxy['getPageIndex']>[0],
      )
    } catch {
      // PDF.js rejects a reference to an object that is no page.
      return null
    }
  } else {
    return null
  }

  return Number.isInteger(pageIndex) && pageIndex >= 0 && pageIndex < pdf.numPages
    ? pageIndex + 1
    : null
}
