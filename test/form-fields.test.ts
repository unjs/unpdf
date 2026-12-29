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
      { name: 'contact', type: 'checkbox', value: 'phone', pageNumber: 1 },
    ])
  })

  it('returns no fields for a document without a form', async () => {
    expect(await extractFormFields(await getPDF())).toEqual([])
  })
})
