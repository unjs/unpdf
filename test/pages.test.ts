import { describe, expect, it } from 'vitest'
import { extractLinkItems, extractLinks, extractTextItems, inspectPages } from '../src/index'
import { getPDF } from './utils'

const secondPageCases: [
  method: string,
  getSecondPage: (data: Uint8Array, options: { pages: number[] }) => Promise<unknown>,
  expected: unknown,
][] = [
  [
    'extractTextItems',
    async (data, options) => {
      const { items } = await extractTextItems(data, options)
      return items.map((pageItems) => pageItems.map((item) => item.str).join(''))
    },
    ['UnJS ecosystemBack to page one'],
  ],
  [
    'extractLinks',
    async (data, options) => {
      const { links } = await extractLinks(data, options)
      return links
    },
    [['https://unjs.io/']],
  ],
  [
    'extractLinkItems',
    async (data, options) => {
      const { links } = await extractLinkItems(data, options)
      return links.map((pageLinks) => pageLinks.map((link) => link.url))
    },
    [['https://unjs.io/', null, null]],
  ],
  [
    'inspectPages',
    async (data, options) => {
      const { pages } = await inspectPages(data, options)
      return pages.map((page) => page.textLength)
    },
    [26],
  ],
]

describe('pages option', () => {
  it.each(secondPageCases)(
    '%s returns the selected page alone',
    async (_method, getSecondPage, expected) => {
      expect(await getSecondPage(await getPDF('document.pdf'), { pages: [2] })).toEqual(expected)
    },
  )
})
