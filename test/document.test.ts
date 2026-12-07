import { Buffer } from 'node:buffer'
import { describe, expect, it, vi } from 'vitest'
import { extractImages, extractText, getDocumentProxy, getMeta } from '../src/index'
import { getPDF, isWorkerd } from './utils'

describe('document lifecycle', () => {
  it('destroys internally created document proxies', async () => {
    const probe = await getDocumentProxy(await getPDF())
    const destroySpy = vi.spyOn(Object.getPrototypeOf(probe.loadingTask), 'destroy')

    try {
      await extractText(await getPDF())

      expect(destroySpy).toHaveBeenCalled()
    } finally {
      destroySpy.mockRestore()
      await probe.loadingTask.destroy()
    }
  })

  it('destroys the loading task of bytes that are not a PDF', async () => {
    const probe = await getDocumentProxy(await getPDF())
    const destroySpy = vi.spyOn(Object.getPrototypeOf(probe.loadingTask), 'destroy')

    try {
      await expect(extractText({ data: new Uint8Array([1, 2, 3]), verbosity: 0 })).rejects.toThrow(
        'Invalid PDF structure',
      )

      expect(destroySpy).toHaveBeenCalled()
    } finally {
      destroySpy.mockRestore()
      await probe.loadingTask.destroy()
    }
  })

  it('does not destroy caller-owned document proxies', async () => {
    const pdf = await getDocumentProxy(await getPDF())
    const destroySpy = vi.spyOn(pdf.loadingTask, 'destroy')

    const { text } = await extractText(pdf)
    expect(text[0]).toBe('Dummy PDF file')
    expect(destroySpy).not.toHaveBeenCalled()

    const { info } = await getMeta(pdf)
    expect(info.Creator).toBe('Writer')
    expect(destroySpy).not.toHaveBeenCalled()

    await pdf.loadingTask.destroy()
  })

  it('preserves extracted image data after destroying the document', async () => {
    const [jpegImage] = await extractImages(await getPDF('pdflatex-image.pdf'), 1)

    const { data, width, height } = jpegImage!
    const centerOffset = ((height / 2) * width + width / 2) * 4

    expect({ width, height }).toEqual({ width: 300, height: 200 })
    expect(Array.from(data.subarray(0, 4))).toEqual([1, 0, 0, 255])
    expect(Array.from(data.subarray(centerOffset, centerOffset + 4))).toEqual([202, 158, 113, 255])
  })
})

describe('binary data', () => {
  it('names the cause when a second call reuses it', async () => {
    const data = await getPDF()
    await extractText(data)

    await expect(getMeta(data)).rejects.toThrow(
      'PDF.js took ownership of this binary data in an earlier call.',
    )
  })
})

describe('getDocumentProxy', () => {
  it('opens a Buffer', async () => {
    const pdf = await getDocumentProxy(Buffer.from(await getPDF()))

    expect(pdf.numPages).toBe(1)
    await pdf.loadingTask.destroy()
  })
})

describe('document sources', () => {
  it('opens a Blob', async () => {
    const { text } = await extractText(new Blob([(await getPDF()).buffer as ArrayBuffer]))

    expect(text).toEqual(['Dummy PDF file'])
  })

  it('opens an encrypted PDF from document parameters with its password', async () => {
    const { text } = await extractText({ data: await getPDF('encrypted.pdf'), password: 'secret' })

    expect(text).toEqual(['Top secret'])
  })

  it('rejects an encrypted PDF without its password', async () => {
    await expect(extractText(await getPDF('encrypted.pdf'))).rejects.toMatchObject({
      name: 'PasswordException',
      message: 'No password given',
    })
  })

  it('lets the options of getDocumentProxy override document parameters', async () => {
    const pdf = await getDocumentProxy(
      { data: await getPDF('encrypted.pdf'), password: 'wrong' },
      { password: 'secret' },
    )

    expect(pdf.numPages).toBe(1)
    await pdf.loadingTask.destroy()
  })

  it('fetches a URL', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response((await getPDF()).buffer as ArrayBuffer))

    try {
      const { text } = await extractText(new URL('https://example.com/sample.pdf'))

      expect(text).toEqual(['Dummy PDF file'])
      expect(String(fetchSpy.mock.calls[0]![0])).toBe('https://example.com/sample.pdf')
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('rejects a URL the server answers with an error status', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('Not found', { status: 404 }))

    try {
      await expect(extractText(new URL('https://example.com/missing.pdf'))).rejects.toThrow(
        'Failed to fetch the PDF: the server responded with status 404.',
      )
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('fetches a `file:` URL instead of reading it from disk', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response((await getPDF()).buffer as ArrayBuffer))

    try {
      await extractText(new URL('file:///sample.pdf'))

      expect(String(fetchSpy.mock.calls[0]![0])).toBe('file:///sample.pdf')
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('fetches a `data:` URL', async () => {
    const base64 = Buffer.from(await getPDF()).toString('base64')
    const { text } = await extractText(new URL(`data:application/pdf;base64,${base64}`))

    expect(text).toEqual(['Dummy PDF file'])
  })

  it('reads a string as binary data, one byte per character', async () => {
    const binaryString = Array.from(await getPDF(), (byte) => String.fromCharCode(byte)).join('')
    const { text } = await extractText(binaryString)

    expect(text).toEqual(['Dummy PDF file'])
  })

  // workerd can't serve the fixture to itself, and PDF.js can't read its response streams.
  it.skipIf(isWorkerd)('lets PDF.js load the `url` of document parameters', async () => {
    const { createServer } = await import('node:http')
    const pdf = await getPDF()
    const server = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': pdf.length })
      response.end(pdf)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))

    try {
      const { port } = server.address() as import('node:net').AddressInfo
      const { text } = await extractText({ url: `http://127.0.0.1:${port}/sample.pdf` })

      expect(text).toEqual(['Dummy PDF file'])
    } finally {
      server.close()
    }
  })
})
