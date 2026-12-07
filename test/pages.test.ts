import { describe, expect, it } from 'vitest'
import { extractLinkItems, extractLinks, extractTextItems, inspectPages } from '../src/index'
import { getPDF } from './utils'

const secondPageResults = {
  extractTextItems: async () => {
    const { items } = await extractTextItems(await getPDF('document.pdf'), { pages: [2] })
    expect(items.map((pageItems) => pageItems.map((item) => item.str).join(''))).toEqual([
      'UnJS ecosystemBack to page one',
    ])
  },
  extractLinks: async () => {
    const { links } = await extractLinks(await getPDF('document.pdf'), { pages: [2] })
    expect(links).toEqual([['https://unjs.io/']])
  },
  extractLinkItems: async () => {
    const { links } = await extractLinkItems(await getPDF('document.pdf'), { pages: [2] })
    expect(links.map((pageLinks) => pageLinks.map((link) => link.url))).toEqual([
      ['https://unjs.io/', null, null],
    ])
  },
  inspectPages: async () => {
    const { pages } = await inspectPages(await getPDF('document.pdf'), { pages: [2] })
    expect(pages.map((page) => page.textLength)).toEqual([26])
  },
}

describe('pages option', () => {
  it.each(Object.entries(secondPageResults))(
    '%s returns the selected page alone',
    async (_method, expectSecondPage) => {
      await expectSecondPage()
    },
  )
})
