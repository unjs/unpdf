# Fixtures

PDF files have been added to the repository for testing purposes. These files are used to test the functionality of the `unpdf` library.

**Sources**:

- [w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf](https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf)
- [github.com/py-pdf/sample-files](https://github.com/py-pdf/sample-files)

**Handcrafted**: minimal PDFs written by [`generate-fixtures.ts`](../../scripts/generate-fixtures.ts) – regenerate them with `node scripts/generate-fixtures.ts`.

- `document.pdf`: two pages of non-embedded `Helvetica` text with runs of spaces; three link annotations with distinct URI actions; on the second page, links to the first page by reference and by page index, and three links that lead nowhere – to a page index past the last page, to the page tree, and to a script; `/Info` and XMP dates
- `encrypted.pdf`: one page with the text `Top secret`, encrypted with 40-bit RC4 under the user password `secret`
- `form.pdf`: an AcroForm across two pages – a filled text field beside the label `Name`, a checked and an unchecked checkbox, a radio group with its second button selected, a combo box, a text field below a parent field, and the unchecked first box of a checkbox group on the first page; on the second page, an unsigned signature field, a push button, and the checked second box of that group
- `hidden-annotation.pdf`: an annotation of the unsupported subtype `/Unsupported` with the invisible flag (`/F 1`) and a visible square annotation
- `tiling-pattern.pdf`: a 20×20 page filled with a colored tiling pattern whose 10×10 cell is red, so rendering it transforms the pattern with a full `DOMMatrix`
- `transparency.pdf`: page content that applies a luminosity soft mask (`/SMask` in `/ExtGState`), forcing PDF.js to request an intermediate canvas from the document-level canvas factory
- `cjk-predefined-cmap.pdf`: a non-embedded CID font encoded via the predefined `UniJIS-UCS2-H` CMap and no `/ToUnicode`, so its text only extracts once PDF.js can load the CMap data
- `image-decoders.pdf`: a 16×4 CCITT Group 4 image and a 2×1 lossless JPEG 2000 image with known pixel values, one for each WASM module PDF.js decodes images with – JBIG2 shares the CCITT module
- `large-jpeg2000.pdf`: one mid-gray JPEG 2000 image per page – 8192×2, 4200×4200, and 4096×4096 – each with three resolution levels, on both sides of the pixel limit unpdf sets in Cloudflare Workers
- `standard-font.pdf`: the non-embedded standard 14 font `Helvetica`
- `images.pdf`: one image per PDF.js paint operation – a 2×1 RGB image XObject, a 2×2 RGB inline image drawn rotated by 90°, a 3×2 image mask inside a form XObject with a translating `/Matrix`, and a 10×2 1-bit gray image XObject – each with known pixel values
- `outline.pdf`: three blank pages under an outline of four top-level entries – one with an explicit destination and a child with a named destination, one with a URI action, one with a go-to action, and one without a target
- `scan-600-dpi.pdf`: an A4 page filled by a black 4960×7016 CCITT Group 4 image
- `scanned-pages.pdf`: four 200×100 pages – a scan in four overlapping strips, the last running off the page; a half-page scan under an OCR layer drawn with text render modes 3 and 7 next to visible text; a blank page; and a page-sized image inside a half-scale form XObject beside an inline image and an image mask sharing one eighth of the page
- `annotation-image.pdf`: a stamp annotation whose appearance stream, rotated by its `/Matrix`, paints a 1×1 inline image into its `/BBox [0 0 1 1]`, so the image still fills the annotation rectangle `[50 60 150 110]`
- `attachments.pdf`: three file specifications in the embedded-files name tree – `factur-x.xml` with a description, `notes.txt` without one, and `missing.txt` without an embedded file
- `unpainted-images.pdf`: two 200×200 pages, each painting one 1×1 image XObject as a visible 50×50 square and again across the whole page where it never shows – inside a luminosity soft mask, which also holds the text `Mask`, and in an optional content group turned off by default, which also holds the text `Hidden`
