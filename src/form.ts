import type { PDFDocumentProxy } from 'unpdf/pdfjs'
import type { DocumentSource } from './utils'
import { withDocument } from './utils'

export interface FormField {
  /** Fully qualified name: the names of the parent fields and the field's own, joined by `.`. */
  name: string
  type: 'text' | 'checkbox' | 'radiobutton' | 'combobox' | 'listbox' | 'button' | 'signature'
  /**
   * Text of a text field, export value of a checked checkbox or the selected
   * radio button (`'Off'` without), or first selected option of a combo or
   * list box. `null` for a box without a selection, a push button, and a
   * signature.
   */
  value: string | null
  /** Number of the page showing the field's first widget. */
  pageNumber: number | null
}

interface PDFJSFieldObject {
  /** Empty for a field that only groups others. */
  type: FormField['type'] | ''
  value?: string | null
  /** Page index, negative for a field on no page. */
  page: number
}

/**
 * Extracts the fields of a document's interactive form, an AcroForm, with the
 * values filled in – which the text of a page lacks.
 */
export async function extractFormFields(
  source: DocumentSource | PDFDocumentProxy,
): Promise<FormField[]> {
  return await withDocument(source, async (pdf) => {
    const fields: FormField[] = []

    for (const [name, fieldObjects] of (await pdf.getFieldObjects()) ?? []) {
      const widgets = (fieldObjects as PDFJSFieldObject[]).filter((fieldObject) => fieldObject.type)
      const firstWidget = widgets[0]
      if (!firstWidget) {
        continue
      }

      const checkedBox =
        firstWidget.type === 'checkbox'
          ? widgets.find(({ type, value }) => type === 'checkbox' && value !== 'Off')
          : undefined

      fields.push({
        name,
        type: firstWidget.type as FormField['type'],
        // PDF.js reports a push button, which holds no value, as `'Off'`.
        value: firstWidget.type === 'button' ? null : ((checkedBox ?? firstWidget).value ?? null),
        pageNumber: firstWidget.page >= 0 ? firstWidget.page + 1 : null,
      })
    }

    return fields
  })
}
