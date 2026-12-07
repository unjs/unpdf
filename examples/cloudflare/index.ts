import { extractText } from 'unpdf'

export default {
  async fetch(): Promise<Response> {
    const { text } = await extractText(
      new URL('https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf'),
      { mergePages: true },
    )

    return new Response(text, {
      headers: {
        'Content-Type': 'text/plain',
        'Cache-Control': 'no-store',
      },
    })
  },
}
