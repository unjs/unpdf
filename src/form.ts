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
      const field = widgets[0]
      if (!field) {
        continue
      }

      const value =
        field.type === 'button'
          ? null
          : field.type === 'checkbox'
            ? (widgets.find((widget) => widget.value && widget.value !== 'Off')?.value ??
              field.value ??
              null)
            : (field.value ?? null)

      fields.push({
        name,
        type: field.type as FormField['type'],
        // PDF.js reports a push button, which holds no value, as `'Off'`.
        value,
        pageNumber: field.page >= 0 ? field.page + 1 : null,
      })
    }

    return fields
  })
}
