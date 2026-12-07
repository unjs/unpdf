import type { PDFDocumentProxy } from 'unpdf/pdfjs'
import type { DocumentSource } from './utils'
import { withDocument } from './utils'

export async function extractLinks(source: DocumentSource | PDFDocumentProxy): Promise<{
  totalPages: number
  links: string[][]
}> {
  return await withDocument(source, async (pdf) => {
    const links: string[][] = []

    // Fetching every page at once multiplies peak memory without finishing sooner.
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      links.push(await getPageLinks(pdf, pageNumber))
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
