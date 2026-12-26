# unpdf

Utilities for PDF extraction and rendering across all JavaScript runtimes – Node.js, Bun, the browser, and serverless environments like Cloudflare Workers. Especially useful for AI applications that need to summarize or analyze PDF documents.

Ships with a serverless build of Mozilla's [PDF.js](https://github.com/mozilla/pdf.js), optimized for edge environments. If you're coming from [`pdf-parse`](https://www.npmjs.com/package/pdf-parse), `unpdf` is a modern, actively maintained alternative with broader runtime support.

## Features

- 🏗️ Works in Node.js 24+, Bun, browsers, and serverless environments ([Cloudflare Workers example](./examples/cloudflare))
- 🪭 Includes serverless build of PDF.js ([`unpdf/pdfjs`](#how-it-works))
- 💬 Extract [text](#extract-text), [images as PNG](#extract-images-as-png), links, the outline, [embedded files](#read-embedded-files), [form fields](#read-filled-in-form-fields), and metadata – no native dependencies
- 🖼️ [Render pages as PNG, JPEG, or WebP](#render-a-page-as-an-image)
- 🔍 [Spot scanned pages](#spot-scanned-pages) before sending them to OCR
- 🧱 Opt-in to a [custom PDF.js build](#custom-pdfjs-build)

## Installation

```bash
# pnpm
pnpm add unpdf

# npm
npm install unpdf
```

## Use Cases

Every method takes binary PDF data (`Uint8Array`, `ArrayBuffer`), another [document source](#open-a-url-an-upload-or-an-encrypted-pdf), or a document proxy from [`getDocumentProxy`](#getdocumentproxy). PDF.js takes ownership of binary data, so it works for one call only. Pass a proxy to run several methods on one document without parsing it again. The methods leave a proxy open, so destroy it with `await pdf.loadingTask.destroy()` once done.

### Extract Text

```ts
import { extractText, getDocumentProxy } from 'unpdf'

const buffer = await fetch(
  'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
).then((res) => res.arrayBuffer())

const pdf = await getDocumentProxy(new Uint8Array(buffer))
const { totalPages, text } = await extractText(pdf, { mergePages: true })
```

Without `mergePages`, `text` holds one string per page. `pages: [1, 2]` extracts only those pages. For coordinates and font sizes, e.g. to detect tables, use [`extractTextItems`](#extracttextitems).

### Open a URL, an Upload, or an Encrypted PDF

Besides binary data, a document opens from a `URL`, which unpdf fetches in full, from a `Blob` such as an uploaded `File`, or from PDF.js document parameters:

```ts
import { extractText } from 'unpdf'

const fetched = await extractText(new URL('https://example.com/report.pdf'))
const uploaded = await extractText(file)
const decrypted = await extractText({ data: buffer, password: 'secret' })
```

A string is binary data, so wrap a URL in `new URL()`. A response with an error status rejects. unpdf fetches a `URL` with redirects followed and no size or time limit, so fetch a URL from user input yourself and pass the bytes. The parameters are those of [PDF.js' `getDocument`](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html#~DocumentInitParameters), such as `verbosity: 0` to silence the warnings PDF.js logs. A missing or wrong password rejects with an error named `PasswordException`. With `{ url }`, PDF.js loads the document itself: in ranges where the server supports them, and with `httpHeaders`, which a `URL` does not take. That fails in Cloudflare Workers, so pass a `URL` there.

### Extract Images as PNG

PNG encoding needs no canvas and no native dependency, so it also runs in Cloudflare Workers:

```ts
import { writeFile } from 'node:fs/promises'
import { extractImages } from 'unpdf'

const images = await extractImages(pdf, 1, { format: 'png' })

for (const [index, image] of images.entries()) await writeFile(`image-${index + 1}.png`, image.data)
```

Without `format`, `data` holds raw RGBA pixels. Each image carries its `bounds` on the page.

In browsers, a document proxy decodes some images into bitmaps, which `extractImages` skips. Pass binary data instead, or create the proxy with `isOffscreenCanvasSupported: false` and `isImageDecoderSupported: false`.

### Render a Page as an Image

Browsers render on a DOM canvas, which a Web Worker lacks. Node.js and Bun need [`@napi-rs/canvas`](https://github.com/Brooooooklyn/canvas), passed as `canvasImport`. Serverless runtimes like Cloudflare Workers have no canvas.

```ts
import { renderPageAsImage } from 'unpdf'

const image = await renderPageAsImage(pdf, 1, {
  canvasImport: () => import('@napi-rs/canvas'),
  scale: 2,
  format: 'jpeg',
  quality: 0.8,
})
```

### Spot Scanned Pages

`inspectPages` measures text and images per page – where to draw the line between a text page and a scan depends on your documents:

```ts
import { inspectPages } from 'unpdf'

const { pages } = await inspectPages(pdf)

// Hidden OCR layers count as invisible text, so subtract them.
const scannedPageNumbers = pages
  .map((page, index) => ({ ...page, pageNumber: index + 1 }))
  .filter((page) => page.textLength - page.invisibleTextLength < 20 && page.imageCoverage > 0.8)
  .map((page) => page.pageNumber)
```

### Read Embedded Files

E-invoices such as ZUGFeRD and Factur-X carry their XML as a file embedded in the PDF:

```ts
import { extractAttachments } from 'unpdf'

const attachments = await extractAttachments(pdf)
const invoice = attachments.find((attachment) => attachment.filename === 'factur-x.xml')
const xml = invoice && new TextDecoder().decode(invoice.data)
```

### Read Filled-In Form Fields

The values filled into a form are not part of a page's text, so `extractText` leaves them out:

```ts
import { extractFormFields } from 'unpdf'

const fields = await extractFormFields(pdf)
const values = Object.fromEntries(fields.map((field) => [field.name, field.value]))
```

### Process Untrusted PDFs

PDF.js does not execute scripts embedded in PDFs, but resource limits are your job:

- **Image decoding:** `maxImageSize` is unlimited by default – pass e.g. `getDocumentProxy(data, { maxImageSize: 16_777_216 })` (~16.8 MP) so a single declared image cannot allocate gigabytes.
- **Page fan-out:** `extractText`, `extractTextItems`, `extractLinks`, `extractLinkItems`, and `inspectPages` process all pages in one call – cap them with `pages`, e.g. `pages: Array.from({ length: 50 }, (_, index) => index + 1)` for the first 50.
- **Embedded files:** `extractAttachments` decompresses every embedded file into memory, and a PDF of 500 KB can hold a file that expands to 500 MB.
- **Timeouts:** racing a call against a timeout does not stop parsing – in Node.js, run extraction in a [worker thread](https://nodejs.org/api/worker_threads.html) and terminate it after a deadline.
- **Memory:** `maxImageSize` caps each image, not their sum, and the `resourceLimits` of a worker thread cap only the JavaScript heap – decoded images and `@napi-rs/canvas` canvases live outside it. Cap memory per process instead, such as in a child process or a container with a memory limit.

## API

`source` is a `DocumentSource` – binary PDF data, a `Blob`, a `URL`, or PDF.js document parameters – or a `PDFDocumentProxy` throughout. `pageNumber` counts from 1. `pages` selects pages by number, in the order given – a method returns one entry per selected page, and skips numbers past the last page.

### `getDocumentProxy`

Creates a `PDFDocumentProxy` with `useSystemFonts: true`. In Node.js with `pdfjs-dist` installed, it uses that package's standard fonts instead of system fonts and its CJK character maps (`cMapUrl`). A PDF.js build other than the serverless one also gets that package's image decoders (`wasmUrl`). Cloudflare Workers have no local `pdfjs-dist` – to extract text from CJK fonts without embedded mappings, pass `cMapUrl: 'https://unpkg.com/pdfjs-dist@6.5.438/cmaps/'`, `cMapPacked: true`, and `useWorkerFetch: true`. Your options override the parameters of the source, and both override the defaults.

```ts
function getDocumentProxy(
  source: DocumentSource,
  options?: DocumentInitParameters,
): Promise<PDFDocumentProxy>
```

### `extractText`

Extracts the text of every page, or one string with `mergePages: true` – line breaks kept, at most one blank line in a row.

```ts
function extractText(
  source,
  options?: { mergePages?: boolean; pages?: number[] },
): Promise<{ totalPages: number; text: string | string[] }>
```

### `extractTextItems`

Extracts positioned text items per page: `str`, `x` and `y` in PDF space (origin bottom-left), `width`, `height`, `fontSize`, `fontFamily`, `dir`, `hasEOL`.

```ts
function extractTextItems(
  source,
  options?: { pages?: number[] },
): Promise<{ totalPages: number; items: StructuredTextItem[][] }>
```

### `extractLinks`

Extracts the URLs of link annotations per page.

```ts
function extractLinks(
  source,
  options?: { pages?: number[] },
): Promise<{ totalPages: number; links: string[][] }>
```

### `extractLinkItems`

Extracts the links of every page with their target and position: `url` for an external link, `targetPageNumber` for a link within the document, and `bounds` in PDF space.

```ts
function extractLinkItems(
  source,
  options?: { pages?: number[] },
): Promise<{ totalPages: number; links: LinkItem[][] }>
```

### `extractOutline`

Extracts the outline, the bookmarks of a document, as a tree: each entry has its `title`, the `targetPageNumber` or `url` it leads to (`null` without), and its nested `items`. A document without an outline returns an empty array.

```ts
function extractOutline(source): Promise<OutlineItem[]>
```

### `extractAttachments`

Extracts the files embedded in the document, each with its `filename`, `description` (empty without), and `data`. Files attached to an annotation on a page are left out.

```ts
function extractAttachments(source): Promise<Attachment[]>
```

### `extractFormFields`

Extracts the fields of an AcroForm, each with its fully qualified `name`, `type`, `value`, and `pageNumber`. `value` is the text of a text field, the export value of a checked checkbox or the selected radio button (`'Off'` without), or the first selected option of a combo or list box. It is `null` for a box without a selection, a push button, and a signature.

```ts
function extractFormFields(source): Promise<FormField[]>
```

### `extractImages`

Extracts the images painted on a page – image XObjects, inline images, and image masks – as RGBA pixels or PNG bytes, each with its `width` and `height` in pixels and its `bounds` in PDF space.

Outside of browsers, a JPEG 2000 image of more than ~16.8 MP comes out scaled down, its sides halved until it fits, or is skipped if it was saved without enough resolution levels. The limit is ~4.2 MP in Cloudflare Workers, which have only 128 MB of memory. It also applies to the images `renderPageAsImage` draws. To raise it, pass `canvasMaxAreaInBytes`, four bytes per pixel, e.g. `getDocumentProxy(data, { canvasMaxAreaInBytes: 4 * 40_000_000 })` for A4 scans at 600 dpi. PDF.js keeps one limit per thread, so set it on the first document each thread opens. Outside of browsers, a `pdfjs-dist` set through [`definePDFJSModule`](#definepdfjsmodule) scales down any JPEG 2000 image over 2048 pixels a side, whatever the option says.

```ts
function extractImages(
  source,
  pageNumber: number,
  options?: { format?: 'rgba' | 'png' },
): Promise<ExtractedImage[]>
```

### `renderPageAsImage`

Renders a page as image bytes, or as a data URL with `toDataURL: true`. `width` or `height` scale the page to that size. A render throws once its canvases would hold more than `maxCanvasPixels` (~134 MP) at once. PDF.js can draw an image through an extra canvas of the image's size, and draws soft masks and transparency groups into extra canvases of up to page size. A page far below the cap can therefore still throw when it holds a huge image, nests many groups, or uses many soft masks. Renders running at once on one document pool their caps, so their canvases together may hold the sum. Pass `Infinity` to lift the cap.

```ts
function renderPageAsImage(
  source,
  pageNumber: number,
  options?: {
    canvasImport?: () => Promise<typeof import('@napi-rs/canvas')>
    scale?: number // Default: 1
    width?: number
    height?: number
    maxCanvasPixels?: number // Default: 134_217_728
    format?: 'png' | 'jpeg' | 'webp' // Default: 'png'
    quality?: number // From 0 to 1, for JPEG and WebP
    toDataURL?: boolean
  },
): Promise<Uint8Array | string>
```

### `inspectPages`

Measures each page: `textLength`, `invisibleTextLength` (text drawn invisibly, as by OCR layers), `imageCount`, and `imageCoverage` (share of the page covered by images, from 0 to 1).

```ts
function inspectPages(
  source,
  options?: { pages?: number[] },
): Promise<{ totalPages: number; pages: PageInspection[] }>
```

### `getMeta`

Extracts the `/Info` dictionary and the XMP metadata (`null` without). `parseDates: true` turns the dates into `Date` objects.

```ts
function getMeta(
  source,
  options?: { parseDates?: boolean },
): Promise<{ info: PDFInfo; metadata: Metadata | null }>
```

### `definePDFJSModule`

Sets the PDF.js build every other method uses. It loads on first use.

```ts
function definePDFJSModule(pdfjs: () => Promise<typeof import('unpdf/pdfjs')>): void
```

### `getResolvedPDFJS`

Returns the resolved PDF.js module – the serverless build, unless `definePDFJSModule` set another – to call the PDF.js API directly.

```ts
function getResolvedPDFJS(): Promise<typeof import('unpdf/pdfjs')>
```

### `registerImageDecoders`

Registers PDF.js' JBIG2 and OpenJPEG decoders, which CCITT, JBIG2, and JPEG 2000 images need, with the serverless PDF.js build. `extractImages`, `renderPageAsImage`, and `inspectPages` call it themselves – call it before decoding these images through PDF.js directly, such as on the pages of a `getDocumentProxy` document. Another build set through `definePDFJSModule`, such as `pdfjs-dist`, ignores it and loads its decoders from `wasmUrl`, which [`getDocumentProxy`](#getdocumentproxy) sets in Node.js.

```ts
function registerImageDecoders(): void
```

## Custom PDF.js Build

`unpdf` uses its serverless build unless you define another one, e.g. to pin a different PDF.js version. Install `pdfjs-dist` and call `definePDFJSModule` before any other method:

```ts
import { definePDFJSModule } from 'unpdf'

definePDFJSModule(() => import('pdfjs-dist/legacy/build/pdf.mjs'))
```

In Node.js, import the legacy build as shown. The default `pdfjs-dist` entry targets current browsers – it fails on Node.js 24 and warns on newer versions. `renderPageAsImage` still requires `canvasImport`, though PDF.js draws with the `@napi-rs/canvas` that `pdfjs-dist` installs as an optional dependency.

## How It Works

> [!NOTE]
> The serverless PDF.js bundle is built from the source of PDF.js v6.5.438. It requires the global `Iterator` constructor (Safari 18.4+); without it, importing the bundle throws.

Heart and soul of this package is the [`pdfjs.rolldown.config.ts`](./pdfjs.rolldown.config.ts) file. It uses [Rolldown](https://rolldown.rs/) to bundle PDF.js for serverless environments. The key techniques:

- **Build seams** that PDF.js keeps for its own builds point at unpdf's modules: rendering creates its intermediate canvases with the `@napi-rs/canvas` module passed as `canvasImport`, and the image decoders load from the bundle.
- **Source patches** cover what PDF.js has no seam for, such as the worker fetching a WASM decoder itself, or retrying a decoder once `registerImageDecoders` has run.
- **Worker inlining** embeds the PDF.js worker directly into the main bundle, since serverless runtimes cannot load separate worker files.
- **Viewer removal** leaves out the text, annotation, XFA, drawing, and editor layers PDF.js offers viewers, plus the helpers that only feed them, since the layers build DOM elements serverless runtimes lack. Build a viewer on `pdfjs-dist` instead.
- **Bundled image decoders** ship PDF.js' JBIG2 and OpenJPEG decoders, WASM and JS fallback, as lazy chunks, so CCITT, JBIG2, and JPEG 2000 images decode without `pdfjs-dist`, and a bundle that only extracts text leaves them out. Bundlers that resolve the `workerd` condition, like Wrangler, ship only the JS fallbacks.
- **Global polyfills** fill in newer APIs like `Promise.try` and `Map.prototype.getOrInsert` for runtimes that lack them, plus `FinalizationRegistry` for Cloudflare Workers.
- **Scoped ponyfills** cover built-ins like `Uint8Array.prototype.toBase64` and `Math.sumPrecise` only as far as PDF.js uses them, so the bundle routes PDF.js' calls to them instead of installing a partial global that other code in the process would feature-detect.

## License

[MIT](./LICENSE) License © 2023-PRESENT [Johann Schopplich](https://github.com/johannschopplich)
