import { describe, expect, it } from 'vitest'
import { extractAttachments } from '../src/index'
import { getPDF } from './utils'

describe('attachments', () => {
  it('extracts the embedded files with their names, descriptions and bytes', async () => {
    const attachments = await extractAttachments(await getPDF('attachments.pdf'))

    expect(
      attachments.map((attachment) => ({
        ...attachment,
        data: new TextDecoder().decode(attachment.data),
      })),
    ).toEqual([
      { filename: 'factur-x.xml', description: 'Invoice data', data: '<invoice>42</invoice>' },
      { filename: 'notes.txt', description: '', data: 'Paid' },
    ])
  })

  it('returns no attachments for a document without embedded files', async () => {
    expect(await extractAttachments(await getPDF())).toEqual([])
  })
})
