import { describe, expect, it } from 'vitest'
import { extractOutline } from '../src/index'
import { getPDF } from './utils'

describe('outline', () => {
  it('extracts the nested entries with the pages and URLs they lead to', async () => {
    const outline = await extractOutline(await getPDF('outline.pdf'))

    expect(outline).toEqual([
      {
        title: 'Chapter 1',
        url: null,
        targetPageNumber: 1,
        items: [{ title: 'Section 1.1', url: null, targetPageNumber: 2, items: [] }],
      },
      { title: 'Website', url: 'https://unjs.io/', targetPageNumber: null, items: [] },
      { title: 'Chapter 2', url: null, targetPageNumber: 3, items: [] },
      { title: 'Appendix', url: null, targetPageNumber: null, items: [] },
    ])
  })

  it('returns no entries for a document without an outline', async () => {
    expect(await extractOutline(await getPDF('standard-font.pdf'))).toEqual([])
  })
})
