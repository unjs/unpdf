import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const fixtures: Record<string, () => Uint8Array> = {
  'annotation-image.pdf': buildAnnotationImage,
  'attachments.pdf': buildAttachments,
  'cjk-predefined-cmap.pdf': buildCJKPredefinedCMap,
  'document.pdf': buildDocument,
  'encrypted.pdf': buildEncrypted,
  'form.pdf': buildForm,
  'hidden-annotation.pdf': buildHiddenAnnotation,
  'image-decoders.pdf': buildImageDecoders,
  'images.pdf': buildImages,
  'large-jpeg2000.pdf': buildLargeJPEG2000,
  'outline.pdf': buildOutline,
  'scan-600-dpi.pdf': buildScan600DPI,
  'scanned-pages.pdf': buildScannedPages,
  'standard-font.pdf': buildStandardFont,
  'tiling-pattern.pdf': buildTilingPattern,
  'transparency.pdf': buildTransparency,
  'unpainted-images.pdf': buildUnpaintedImages,
}

for (const [fileName, build] of Object.entries(fixtures))
  await writeFile(join(import.meta.dirname, '../test/fixtures', fileName), build())

function buildAnnotationImage(): Uint8Array {
  const appearance = 'q 1 0 0 1 0 0 cm BI /W 1 /H 1 /CS /G /BPC 8 ID \x80 EI Q'

  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Annots [5 0 R] >>',
    stream('', ''),
    '<< /Type /Annot /Subtype /Stamp /Rect [50 60 150 110] /F 4 /AP << /N 6 0 R >> >>',
    stream('/Type /XObject /Subtype /Form /BBox [0 0 1 1] /Matrix [0 1 -1 0 0 0]', appearance),
  ])
}

function buildAttachments(): Uint8Array {
  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R /Names << /EmbeddedFiles << /Names [(factur-x.xml) 4 0 R (notes.txt) 6 0 R (missing.txt) 8 0 R] >> >> >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] >>',
    '<< /Type /Filespec /F (factur-x.xml) /UF (factur-x.xml) /Desc (Invoice data) /EF << /F 5 0 R >> >>',
    stream('/Type /EmbeddedFile /Subtype /text#2Fxml', '<invoice>42</invoice>'),
    '<< /Type /Filespec /F (notes.txt) /EF << /F 7 0 R >> >>',
    stream('/Type /EmbeddedFile', 'Paid'),
    '<< /Type /Filespec /F (missing.txt) >>',
  ])
}

function buildCJKPredefinedCMap(): Uint8Array {
  const text = '日本語テキスト'
  const ucs2Hex = [...text]
    .map((char) => char.charCodeAt(0).toString(16).padStart(4, '0').toUpperCase())
    .join('')

  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    stream('', `BT /F1 24 Tf 20 100 Td <${ucs2Hex}> Tj ET`),
    '<< /Type /Font /Subtype /Type0 /BaseFont /KozMinPro-Regular /Encoding /UniJIS-UCS2-H /DescendantFonts [6 0 R] >>',
    '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /KozMinPro-Regular /CIDSystemInfo << /Registry (Adobe) /Ordering (Japan1) /Supplement 4 >> /FontDescriptor 7 0 R /DW 1000 >>',
    '<< /Type /FontDescriptor /FontName /KozMinPro-Regular /Flags 4 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 700 /StemV 80 >>',
  ])
}

function buildDocument(): Uint8Array {
  const xmp = [
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/">',
    '<xmp:CreateDate>2024-01-15T10:30:00+01:00</xmp:CreateDate>',
    '<xmp:ModifyDate>2024-02-20T12:00:00Z</xmp:ModifyDate>',
    '<xmp:MetadataDate>2024-02-21T08:15:00Z</xmp:MetadataDate>',
    '</rdf:Description>',
    '</rdf:RDF>',
    '</x:xmpmeta>',
    '<?xpacket end="w"?>',
  ].join('\n')
  // Runs of spaces between words and a wide `TJ` gap each extract as one space.
  const firstPage = [
    'BT /F1 12 Tf 20 160 Td (Links   to  pages) Tj',
    '0 -20 Td (   unpdf    on GitHub  ) Tj',
    '0 -20 Td [(PDF.js) -3000 (by Mozilla)] TJ ET',
  ].join('\n')
  const secondPage = [
    'BT /F1 12 Tf 20 160 Td (UnJS    ecosystem) Tj',
    '0 -20 Td (Back  to page one) Tj ET',
  ].join('\n')
  const page =
    '/Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 5 0 R >> >>'

  return serializePDF(
    [
      '<< /Type /Catalog /Pages 2 0 R /Metadata 4 0 R >>',
      '<< /Type /Pages /Kids [6 0 R 10 0 R] /Count 2 >>',
      "<< /CreationDate (D:20240115103000+01'00') /ModDate (D:20240220120000Z) >>",
      stream('/Type /Metadata /Subtype /XML', xmp),
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      `<< ${page} /Contents 7 0 R /Annots [8 0 R 9 0 R] >>`,
      stream('', firstPage),
      linkAnnotation('[20 136 150 152]', '/A << /S /URI /URI (https://github.com/unjs/unpdf) >>'),
      linkAnnotation(
        '[20 116 150 132]',
        '/A << /S /URI /URI (https://mozilla.github.io/pdf.js/) >>',
      ),
      `<< ${page} /Contents 11 0 R /Annots [12 0 R 13 0 R 14 0 R 15 0 R 16 0 R 17 0 R] >>`,
      stream('', secondPage),
      linkAnnotation('[20 156 150 172]', '/A << /S /URI /URI (https://unjs.io/) >>'),
      linkAnnotation('[20 136 150 152]', '/Dest [6 0 R /Fit]'),
      linkAnnotation('[20 116 150 132]', '/Dest [0 /Fit]'),
      linkAnnotation('[20 96 150 112]', '/Dest [7 /Fit]'),
      linkAnnotation('[20 76 150 92]', '/Dest [2 0 R /Fit]'),
      linkAnnotation('[20 56 150 72]', '/A << /S /JavaScript /JS (app.beep\\(\\)) >>'),
    ],
    { infoObjectNumber: 3 },
  )

  function linkAnnotation(rectangle: string, target: string) {
    return `<< /Type /Annot /Subtype /Link /Rect ${rectangle} /Border [0 0 0] ${target} >>`
  }
}

function buildEncrypted(): Uint8Array {
  // The standard security handler in revision 2: 40-bit RC4, with the user
  // password as the owner password.
  const padding =
    '\x28\xBF\x4E\x5E\x4E\x75\x8A\x41\x64\x00\x4E\x56\xFF\xFA\x01\x08' +
    '\x2E\x2E\x00\xB6\xD0\x68\x3E\x80\x2F\x0C\xA9\xFE\x64\x53\x69\x7A'
  const paddedPassword = `secret${padding}`.slice(0, 32)
  const id = '\x75\x6E\x70\x64\x66\x2D\x65\x6E\x63\x72\x79\x70\x74\x65\x64\x21'
  // All permissions, as the four low-order-first bytes of `/P -4`.
  const permissions = '\xFC\xFF\xFF\xFF'
  const ownerEntry = rc4(md5(paddedPassword).slice(0, 5), paddedPassword)
  const fileKey = md5(paddedPassword + ownerEntry + permissions + id).slice(0, 5)
  const userEntry = rc4(fileKey, padding)
  const contentObjectNumber = 4
  const objectKey = md5(
    `${fileKey}${String.fromCharCode(contentObjectNumber)}\x00\x00\x00\x00`,
  ).slice(0, 10)

  return serializePDF(
    [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
      stream('', rc4(objectKey, 'BT /F1 12 Tf 20 160 Td (Top secret) Tj ET')),
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      `<< /Filter /Standard /V 1 /R 2 /O <${hex(ownerEntry)}> /U <${hex(userEntry)}> /P -4 >>`,
    ],
    { trailer: `/Encrypt 6 0 R /ID [<${hex(id)}> <${hex(id)}>]` },
  )

  function md5(data: string) {
    return createHash('md5').update(data, 'latin1').digest('latin1')
  }

  function rc4(key: string, data: string) {
    const state = Array.from({ length: 256 }, (_, index) => index)
    for (let i = 0, j = 0; i < 256; i++) {
      j = (j + state[i]! + key.charCodeAt(i % key.length)) & 255
      ;[state[i], state[j]] = [state[j]!, state[i]!]
    }

    let output = ''
    for (let index = 0, i = 0, j = 0; index < data.length; index++) {
      i = (i + 1) & 255
      j = (j + state[i]!) & 255
      ;[state[i], state[j]] = [state[j]!, state[i]!]
      output += String.fromCharCode(data.charCodeAt(index) ^ state[(state[i]! + state[j]!) & 255]!)
    }
    return output
  }

  function hex(data: string) {
    return Array.from(data, (char) => char.charCodeAt(0).toString(16).padStart(2, '0')).join('')
  }
}

function buildForm(): Uint8Array {
  const widget = '/Type /Annot /Subtype /Widget'
  const appearance = (state: string) => `/AP << /N << /${state} 6 0 R /Off 6 0 R >> >>`

  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [7 0 R 8 0 R 9 0 R 10 0 R 13 0 R 14 0 R 16 0 R 17 0 R 18 0 R] /DA (/Helv 0 Tf 0 g) >> >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /Contents 5 0 R /Annots [7 0 R 8 0 R 9 0 R 11 0 R 12 0 R 13 0 R 15 0 R 19 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Annots [16 0 R 17 0 R 20 0 R] >>',
    stream('', 'BT /F1 12 Tf 10 180 Td (Name) Tj ET'),
    stream('/Type /XObject /Subtype /Form /BBox [0 0 10 10]', ''),
    `<< ${widget} /FT /Tx /T (name) /V (Ada Lovelace) /Rect [60 175 190 195] >>`,
    `<< ${widget} /FT /Btn /T (newsletter) /V /Yes /AS /Yes /Rect [10 150 20 160] ${appearance('Yes')} >>`,
    `<< ${widget} /FT /Btn /T (terms) /V /Off /AS /Off /Rect [10 130 20 140] ${appearance('Yes')} >>`,
    '<< /FT /Btn /Ff 32768 /T (plan) /V /pro /Kids [11 0 R 12 0 R] >>',
    `<< ${widget} /Parent 10 0 R /AS /Off /Rect [10 110 20 120] ${appearance('basic')} >>`,
    `<< ${widget} /Parent 10 0 R /AS /pro /Rect [30 110 40 120] ${appearance('pro')} >>`,
    `<< ${widget} /FT /Ch /Ff 131072 /T (country) /V (DE) /Opt [[(DE) (Germany)] [(FR) (France)]] /Rect [10 80 110 100] >>`,
    '<< /T (address) /Kids [15 0 R] >>',
    `<< ${widget} /Parent 14 0 R /FT /Tx /T (city) /V (London) /Rect [10 50 110 70] >>`,
    `<< ${widget} /FT /Sig /T (signature) /Rect [10 150 110 190] >>`,
    `<< ${widget} /FT /Btn /Ff 65536 /T (submit) /Rect [10 110 60 130] >>`,
    '<< /FT /Btn /T (contact) /V /phone /Kids [19 0 R 20 0 R] >>',
    `<< ${widget} /Parent 18 0 R /AS /Off /Rect [10 30 20 40] ${appearance('email')} >>`,
    `<< ${widget} /Parent 18 0 R /AS /phone /Rect [10 80 20 90] ${appearance('phone')} >>`,
  ])
}

function buildHiddenAnnotation(): Uint8Array {
  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Annots [4 0 R 5 0 R] >>',
    '<< /Type /Annot /Subtype /Unsupported /Rect [10 10 50 50] /F 1 >>',
    '<< /Type /Annot /Subtype /Square /Rect [60 60 100 100] >>',
  ])
}

function buildImageDecoders(): Uint8Array {
  // Black on the left in the top two rows, on the right in the bottom two – encoded by libtiff.
  const ccitt = '\x33\x17\x26\xA2\xF8\x00\x80\x08'
  // Red, blue – a lossless codestream encoded by OpenJPEG.
  const jpx =
    '\xFF\x4F\xFF\x51\x00\x2F\x00\x00\x00\x00\x00\x02\x00\x00\x00\x01\x00\x00\x00\x00\x00\x00\x00\x00' +
    '\x00\x00\x00\x02\x00\x00\x00\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00\x03\x07\x01\x01\x07\x01\x01' +
    '\x07\x01\x01\xFF\x52\x00\x0C\x00\x00\x00\x01\x01\x00\x04\x04\x00\x01\xFF\x5C\x00\x04\x40\x40\xFF' +
    '\x90\x00\x0A\x00\x00\x00\x00\x00\x1E\x00\x01\xFF\x93\xCF\xB4\x0C\x09\x37\x1F\xDF\x80\x10\x0B\x1B' +
    '\xDF\x80\x10\x04\x27\xFF\xD9'

  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /XObject << /Fax1 5 0 R /Jpx1 6 0 R >> >> /Contents 4 0 R >>',
    stream('', 'q 64 0 0 16 10 10 cm /Fax1 Do Q\nq 20 0 0 10 10 50 cm /Jpx1 Do Q'),
    stream(
      '/Type /XObject /Subtype /Image /Width 16 /Height 4 /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns 16 /Rows 4 /BlackIs1 true >>',
      ccitt,
    ),
    stream('/Type /XObject /Subtype /Image /Width 2 /Height 1 /Filter /JPXDecode', jpx),
  ])
}

function buildImages(): Uint8Array {
  // Red, green / blue, white.
  const inlineRGB = '\xFF\x00\x00\x00\xFF\x00\x00\x00\xFF\xFF\xFF\xFF'
  const content = [
    'q 100 0 0 50 10 20 cm /Im1 Do Q',
    `q 0 40 -40 0 150 100 cm BI /W 2 /H 2 /CS /RGB /BPC 8 ID ${inlineRGB} EI Q`,
    '/Fm1 Do',
    'q 50 0 0 10 20 250 cm /Gray1 Do Q',
  ].join('\n')
  // Red, blue.
  const rgb = '\xFF\x00\x00\x00\x00\xFF'
  // One padded byte per row: 010 / 101, where 0 is painted.
  const mask = '\x40\xA0'
  // Two padded bytes per row: 1111000001 / 0000111110, where 0 is black.
  const gray = '\xF0\x40\x0F\x80'

  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /XObject << /Im1 5 0 R /Fm1 6 0 R /Gray1 8 0 R >> >> /Contents 4 0 R >>',
    stream('', content),
    stream(
      '/Type /XObject /Subtype /Image /Width 2 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8',
      rgb,
    ),
    stream(
      '/Type /XObject /Subtype /Form /BBox [0 0 300 300] /Matrix [1 0 0 1 0 100] /Resources << /XObject << /Mask1 7 0 R >> >>',
      'q 0 0 1 rg 30 0 0 20 200 50 cm /Mask1 Do Q',
    ),
    stream('/Type /XObject /Subtype /Image /Width 3 /Height 2 /ImageMask true', mask),
    stream(
      '/Type /XObject /Subtype /Image /Width 10 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 1',
      gray,
    ),
  ])
}

function buildLargeJPEG2000(): Uint8Array {
  const sizes = [
    [8192, 2],
    [4200, 4200],
    [4096, 4096],
  ] as const

  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>',
    ...sizes.map(
      (_, index) =>
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /XObject << /Jpx1 ${7 + index} 0 R >> >> /Contents 6 0 R >>`,
    ),
    stream('', 'q 200 0 0 200 0 0 cm /Jpx1 Do Q'),
    ...sizes.map(([width, height]) =>
      stream(
        `/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /JPXDecode`,
        encodeGrayJPEG2000(width, height),
      ),
    ),
  ])

  /** Leaves every packet of the codestream empty, which decodes to mid-gray. */
  function encodeGrayJPEG2000(width: number, height: number): string {
    const size = uint32(width) + uint32(height)
    const origin = uint32(0) + uint32(0)

    return (
      `\xFF\x4F\xFF\x51\x00\x29\x00\x00${size}${origin}${size}${origin}\x00\x01\x07\x01\x01` +
      '\xFF\x52\x00\x0C\x00\x00\x00\x01\x00\x02\x04\x04\x00\x01' +
      '\xFF\x5C\x00\x0A\x40\x40\x48\x48\x50\x48\x48\x50' +
      '\xFF\x90\x00\x0A\x00\x00\x00\x00\x00\x11\x00\x01\xFF\x93\x00\x00\x00\xFF\xD9'
    )
  }

  function uint32(value: number): string {
    return String.fromCharCode(
      value >>> 24,
      (value >>> 16) & 0xff,
      (value >>> 8) & 0xff,
      value & 0xff,
    )
  }
}

function buildOutline(): Uint8Array {
  const page = '/Type /Page /Parent 2 0 R /MediaBox [0 0 200 100]'

  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R /Outlines 6 0 R /Names << /Dests << /Names [(section) [4 0 R /Fit]] >> >> >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>',
    `<< ${page} >>`,
    `<< ${page} >>`,
    `<< ${page} >>`,
    '<< /Type /Outlines /First 7 0 R /Last 11 0 R /Count 4 >>',
    '<< /Title (Chapter 1) /Parent 6 0 R /Next 9 0 R /First 8 0 R /Last 8 0 R /Count 1 /Dest [3 0 R /Fit] >>',
    '<< /Title (Section 1.1) /Parent 7 0 R /Dest (section) >>',
    '<< /Title (Website) /Parent 6 0 R /Prev 7 0 R /Next 10 0 R /A << /S /URI /URI (https://unjs.io/) >> >>',
    '<< /Title (Chapter 2) /Parent 6 0 R /Prev 9 0 R /Next 11 0 R /A << /S /GoTo /D [5 0 R /XYZ 0 100 0] >> >>',
    '<< /Title (Appendix) /Parent 6 0 R /Prev 10 0 R >>',
  ])
}

function buildScan600DPI(): Uint8Array {
  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Scan 5 0 R >> >> /Contents 4 0 R >>',
    stream('', 'q 595 0 0 842 0 0 cm /Scan Do Q'),
    // CCITT Group 4 encodes a white row below a white one as a single 1 bit, and
    // `/BlackIs1` turns white into 0, which `/DeviceGray` paints black.
    stream(
      '/Type /XObject /Subtype /Image /Width 4960 /Height 7016 /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns 4960 /Rows 7016 /BlackIs1 true >>',
      '\xFF'.repeat(7016 / 8),
    ),
  ])
}

function buildScannedPages(): Uint8Array {
  const objects: (string | undefined)[] = []
  const pageObjectNumbers = [10, 20, 30, 40]
  const resources =
    '/Resources << /XObject << /Im1 3 0 R /Fm1 5 0 R /Mask1 6 0 R >> /Font << /F1 4 0 R >> >>'

  define(1, '<< /Type /Catalog /Pages 2 0 R >>')
  define(
    2,
    `<< /Type /Pages /Kids [${pageObjectNumbers.map((number) => `${number} 0 R`).join(' ')}] /Count ${pageObjectNumbers.length} >>`,
  )
  define(
    3,
    stream(
      '/Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8',
      '\x80',
    ),
  )
  define(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  define(
    5,
    stream(
      '/Type /XObject /Subtype /Form /BBox [0 0 200 100] /Matrix [0.5 0 0 0.5 0 0] /Resources << /XObject << /Im1 3 0 R >> >>',
      'q 200 0 0 100 0 0 cm /Im1 Do Q',
    ),
  )
  define(6, stream('/Type /XObject /Subtype /Image /Width 8 /Height 1 /ImageMask true', '\x0F'))
  definePage(10, [0, 25, 50, 75].map((y) => `q 200 0 0 30 0 ${y} cm /Im1 Do Q`).join('\n'))
  // The `Q` after `3 Tr` restores visible text; `7 Tr` then runs through `TJ`, `'` and `"`.
  definePage(
    20,
    [
      'q 100 0 0 100 0 0 cm /Im1 Do Q',
      'q BT 3 Tr /F1 12 Tf 10 80 Td (Hello World) Tj ET Q',
      'BT /F1 12 Tf 10 20 Td (xyz) Tj ET',
      'BT 7 Tr /F1 12 Tf 14 TL 10 60 Td [(Ab) -200 (cd)] TJ (ef) \' 0 0 (gh) " ET',
    ].join('\n'),
  )
  definePage(30, '')
  definePage(
    40,
    [
      '/Fm1 Do',
      'q 50 0 0 50 150 50 cm BI /W 1 /H 1 /CS /G /BPC 8 ID \x80 EI Q',
      'q 50 0 0 50 150 50 cm /Mask1 Do Q',
    ].join('\n'),
  )

  return serializePDF(objects)

  function define(objectNumber: number, body: string) {
    objects[objectNumber - 1] = body
  }

  function definePage(objectNumber: number, content: string) {
    define(
      objectNumber,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] ${resources} /Contents ${objectNumber + 1} 0 R >>`,
    )
    define(objectNumber + 1, stream('', content))
  }
}

function buildStandardFont(): Uint8Array {
  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    stream('', 'BT /F1 24 Tf 20 100 Td (Hello Helvetica) Tj ET'),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ])
}

function buildTilingPattern(): Uint8Array {
  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 20 20] /Resources << /Pattern << /P1 5 0 R >> >> /Contents 4 0 R >>',
    stream('', '/Pattern cs /P1 scn 0 0 20 20 re f'),
    stream(
      '/Type /Pattern /PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 10 10] /XStep 10 /YStep 10 /Resources << >>',
      '1 0 0 rg 0 0 10 10 re f',
    ),
  ])
}

function buildTransparency(): Uint8Array {
  return serializePDF([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /ExtGState << /GS0 << /Type /ExtGState /SMask << /Type /Mask /S /Luminosity /G 5 0 R >> >> >> >> /Contents 4 0 R >>',
    stream('', 'q /GS0 gs 1 0 0 rg 0 0 200 200 re f Q'),
    stream(
      '/Type /XObject /Subtype /Form /BBox [0 0 200 200] /Group << /S /Transparency /CS /DeviceGray >>',
      '0.5 g 0 0 200 200 re f',
    ),
  ])
}

function buildUnpaintedImages(): Uint8Array {
  const objects: string[] = []
  const catalog = add('')
  const pages = add('')
  const image = add(
    stream(
      '/Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8',
      '\xFF\x00\x00',
    ),
  )
  const hiddenLayer = add('<< /Type /OCG /Name (Hidden) >>')
  const visibleLayer = add('<< /Type /OCG /Name (Visible) >>')
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  const softMask = add(
    stream(
      `/Type /XObject /Subtype /Form /BBox [0 0 200 200] /Group << /S /Transparency /CS /DeviceGray >> /Resources << /Font << /F1 ${font} 0 R >> /XObject << /Im1 ${image} 0 R >> >>`,
      'q 200 0 0 200 0 0 cm /Im1 Do Q BT /F1 12 Tf 10 100 Td (Mask) Tj ET',
    ),
  )
  const graphicsState = add(
    `<< /Type /ExtGState /SMask << /Type /Mask /S /Luminosity /G ${softMask} 0 R >> >>`,
  )
  const resources = `<< /Font << /F1 ${font} 0 R >> /XObject << /Im1 ${image} 0 R >> /ExtGState << /G1 ${graphicsState} 0 R >> /Properties << /Off ${hiddenLayer} 0 R /On ${visibleLayer} 0 R >> >>`
  const visibleImage = 'q 50 0 0 50 0 0 cm /Im1 Do Q'
  const kids = [
    `q /G1 gs 0 0 1 rg 0 0 200 200 re f Q ${visibleImage}`,
    `/OC /Off BDC q 200 0 0 200 0 0 cm /Im1 Do Q BT /F1 12 Tf 10 100 Td (Hidden) Tj ET EMC /OC /On BDC ${visibleImage} EMC`,
  ].map((content) => {
    const contentStream = add(stream('', content))
    return add(
      `<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 200 200] /Resources ${resources} /Contents ${contentStream} 0 R >>`,
    )
  })
  objects[catalog - 1] =
    `<< /Type /Catalog /Pages ${pages} 0 R /OCProperties << /OCGs [${hiddenLayer} 0 R ${visibleLayer} 0 R] /D << /OFF [${hiddenLayer} 0 R] >> >> >>`
  objects[pages - 1] =
    `<< /Type /Pages /Kids [${kids.map((kid) => `${kid} 0 R`).join(' ')}] /Count ${kids.length} >>`

  return serializePDF(objects)

  function add(body: string) {
    objects.push(body)
    return objects.length
  }
}

function stream(dictionary: string, data: string): string {
  return `<< ${dictionary ? `${dictionary} ` : ''}/Length ${data.length} >>\nstream\n${data}\nendstream`
}

/**
 * Serializes objects into a PDF file with a classic cross-reference table.
 * Object `n` sits at index `n - 1`, and a gap becomes a free entry.
 * Every string is one byte per character.
 */
function serializePDF(
  objects: (string | undefined)[],
  { infoObjectNumber, trailer = '' }: { infoObjectNumber?: number; trailer?: string } = {},
): Uint8Array {
  let pdf = '%PDF-1.7\n'
  const xrefEntries = ['0000000000 65535 f ']

  for (const [index, body] of objects.entries()) {
    if (body === undefined) {
      xrefEntries.push('0000000000 65535 f ')
      continue
    }
    xrefEntries.push(`${String(pdf.length).padStart(10, '0')} 00000 n `)
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`
  }

  const xrefOffset = pdf.length
  pdf += `xref\n0 ${xrefEntries.length}\n${xrefEntries.map((entry) => `${entry}\n`).join('')}`
  const info = infoObjectNumber === undefined ? '' : ` /Info ${infoObjectNumber} 0 R`
  pdf += `trailer\n<< /Size ${xrefEntries.length} /Root 1 0 R${info}${trailer && ` ${trailer}`} >>\nstartxref\n${xrefOffset}\n%%EOF\n`

  return Uint8Array.from(pdf, (char) => char.charCodeAt(0))
}
