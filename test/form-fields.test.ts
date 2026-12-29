import { describe, expect, it } from 'vitest'
import { extractFormFields } from '../src/index'
import { getPDF } from './utils'

describe('form fields', () => {
  it('extracts each field with its qualified name, type, value and page', async () => {
    const fields = await extractFormFields(await getPDF('form.pdf'))

    expect(fields).toEqual([
      { name: 'name', type: 'text', value: 'Ada Lovelace', pageNumber: 1 },
      { name: 'newsletter', type: 'checkbox', value: 'Yes', pageNumber: 1 },
      { name: 'terms', type: 'checkbox', value: 'Off', pageNumber: 1 },
      { name: 'plan', type: 'radiobutton', value: 'pro', pageNumber: 1 },
      { name: 'country', type: 'combobox', value: 'DE', pageNumber: 1 },
      { name: 'address.city', type: 'text', value: 'London', pageNumber: 1 },
      { name: 'signature', type: 'signature', value: null, pageNumber: 2 },
      { name: 'submit', type: 'button', value: null, pageNumber: 2 },
    ])
  })

  it('returns no fields for a document without a form', async () => {
    expect(await extractFormFields(await getPDF())).toEqual([])
  })

  it('extracts checked export value from multi-widget checkbox groups', async () => {
    const pdf = buildCheckboxGroupPDF()

    expect(await extractFormFields(pdf)).toEqual([
      { name: 'consent', type: 'checkbox', value: 'Yes', pageNumber: 1 },
      { name: 'gender', type: 'checkbox', value: 'Female', pageNumber: 1 },
      { name: 'unchecked', type: 'checkbox', value: 'Off', pageNumber: 1 },
    ])
  })
})

function buildCheckboxGroupPDF(): Uint8Array {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [5 0 R 8 0 R 11 0 R] >> >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Annots [6 0 R 7 0 R 9 0 R 10 0 R 12 0 R 13 0 R] /Resources << >> >>',
    '<< /Type /XObject /Subtype /Form /BBox [0 0 10 10] /Length 0 >>\nstream\n\nendstream',
    '<< /FT /Btn /T (consent) /V /Yes /Kids [6 0 R 7 0 R] >>',
    '<< /Type /Annot /Subtype /Widget /Parent 5 0 R /Rect [10 10 20 20] /AS /Off /AP << /N << /No 4 0 R /Off 4 0 R >> >> >>',
    '<< /Type /Annot /Subtype /Widget /Parent 5 0 R /Rect [30 10 40 20] /AS /Yes /AP << /N << /Yes 4 0 R /Off 4 0 R >> >> >>',
    '<< /FT /Btn /T (gender) /V /Female /Kids [9 0 R 10 0 R] >>',
    '<< /Type /Annot /Subtype /Widget /Parent 8 0 R /Rect [10 40 20 50] /AP << /N << /Male 4 0 R /Off 4 0 R >> >> >>',
    '<< /Type /Annot /Subtype /Widget /Parent 8 0 R /Rect [30 40 40 50] /AP << /N << /Female 4 0 R /Off 4 0 R >> >> >>',
    '<< /FT /Btn /T (unchecked) /V /Off /Kids [12 0 R 13 0 R] >>',
    '<< /Type /Annot /Subtype /Widget /Parent 11 0 R /Rect [10 70 20 80] /AS /Off /AP << /N << /A 4 0 R /Off 4 0 R >> >> >>',
    '<< /Type /Annot /Subtype /Widget /Parent 11 0 R /Rect [30 70 40 80] /AS /Off /AP << /N << /B 4 0 R /Off 4 0 R >> >> >>',
  ]

  let body = '%PDF-1.4\n'
  const offsets: number[] = []
  for (let i = 0; i < objects.length; i++) {
    offsets.push(body.length)
    body += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
  }

  const xrefOffset = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) {
    body += `${String(offset).padStart(10, '0')} 00000 n \n`
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`

  return new TextEncoder().encode(body)
}
