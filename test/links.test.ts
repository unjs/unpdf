import { describe, expect, it } from 'vitest'
import { extractLinkItems, extractLinks } from '../src/index'
import { getPDF } from './utils'

describe('links', () => {
  it('extractLinks extracts the URL of each external link per page', async () => {
    const { links, totalPages } = await extractLinks(await getPDF('document.pdf'))

    expect(totalPages).toBe(2)
    expect(links).toEqual([
      ['https://github.com/unjs/unpdf', 'https://mozilla.github.io/pdf.js/'],
      ['https://unjs.io/'],
    ])
  })

  it('extractLinkItems extracts the links leading to a URL or a page, with their bounds', async () => {
    const { links, totalPages } = await extractLinkItems(await getPDF('document.pdf'))

    expect(totalPages).toBe(2)
    expect(links).toEqual([
      [
        {
          url: 'https://github.com/unjs/unpdf',
          targetPageNumber: null,
          bounds: { x: 20, y: 136, width: 130, height: 16 },
        },
        {
          url: 'https://mozilla.github.io/pdf.js/',
          targetPageNumber: null,
          bounds: { x: 20, y: 116, width: 130, height: 16 },
        },
      ],
      [
        {
          url: 'https://unjs.io/',
          targetPageNumber: null,
          bounds: { x: 20, y: 156, width: 130, height: 16 },
        },
        { url: null, targetPageNumber: 1, bounds: { x: 20, y: 136, width: 130, height: 16 } },
        { url: null, targetPageNumber: 1, bounds: { x: 20, y: 116, width: 130, height: 16 } },
      ],
    ])
  })
})
