import type { PDFDocumentProxy } from 'unpdf/pdfjs'
import type { DocumentSource } from './utils'
import { withDocument } from './utils'

export interface Attachment {
  filename: string
  /** Empty for an attachment without a description. */
  description: string
  data: Uint8Array
}

/**
 * Extracts the files embedded in a document, such as the XML invoice of a
 * ZUGFeRD or Factur-X PDF. Files attached to an annotation on a page are left
 * out.
 */
export async function extractAttachments(
  source: DocumentSource | PDFDocumentProxy,
): Promise<Attachment[]> {
  return await withDocument(source, async (pdf) => {
    const attachments: Attachment[] = []

    for (const [id, { filename, description, content }] of (await pdf.getAttachments()) ?? []) {
      const data = content ?? (await pdf.getAttachmentContent(id))
      if (data) {
        attachments.push({ filename, description, data })
      }
    }

    return attachments
  })
}
