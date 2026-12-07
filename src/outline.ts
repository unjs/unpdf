import type { PDFDocumentProxy } from 'unpdf/pdfjs'
import type { DocumentSource } from './utils'
import { resolveDestinationPageNumber } from './_internal/destination'
import { withDocument } from './utils'

export interface OutlineItem {
  title: string
  /** URL the entry leads to, `null` for an entry leading into the document or nowhere. */
  url: string | null
  /** Number of the page the entry leads to, `null` for an entry leading to a URL or nowhere. */
  targetPageNumber: number | null
  items: OutlineItem[]
}

type PDFJSOutline = NonNullable<Awaited<ReturnType<PDFDocumentProxy['getOutline']>>>

/** Extracts the outline of a document, its bookmarks. */
export async function extractOutline(
  source: DocumentSource | PDFDocumentProxy,
): Promise<OutlineItem[]> {
  return await withDocument(source, async (pdf) =>
    resolveOutlineItems(pdf, (await pdf.getOutline()) ?? []),
  )
}

async function resolveOutlineItems(
  pdf: PDFDocumentProxy,
  outline: PDFJSOutline,
): Promise<OutlineItem[]> {
  return await Promise.all(
    outline.map(async ({ title, url, dest, items }) => ({
      title,
      url: url ?? null,
      targetPageNumber: url ? null : await resolveDestinationPageNumber(pdf, dest),
      items: await resolveOutlineItems(pdf, items),
    })),
  )
}
