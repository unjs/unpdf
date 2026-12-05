import { execFile } from 'node:child_process'
import { access, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import pdfjsDistPackage from 'pdfjs-dist/package.json' with { type: 'json' }

const execFileAsync = promisify(execFile)
// Release of the installed `pdfjs-dist`, so the bundle and the shipped
// declarations stay one version.
const tag = `v${pdfjsDistPackage.version}`
const sourceDir = resolve(import.meta.dirname, '../vendor/pdf.js')

const isCheckoutCurrent = await isCheckoutAtTag()

if (!isCheckoutCurrent) {
  const hasCheckout = await access(sourceDir).then(
    () => true,
    () => false,
  )
  if (hasCheckout)
    console.info(
      `Replacing the PDF.js checkout in vendor/pdf.js with ${tag}, discarding any local changes there.`,
    )
  await rm(sourceDir, { recursive: true, force: true })
  await execFileAsync('git', ['init', '--quiet', sourceDir])
  await git('remote', 'add', 'origin', 'https://github.com/mozilla/pdf.js.git')
}
// The bundle needs only the library sources and the decoders they import, which
// spares the test PDFs that make up most of the repository. Cone mode adds the
// root files, `LICENSE` among them. A current checkout takes the list too, in
// case it changed.
await git(
  'sparse-checkout',
  'set',
  '--cone',
  'src',
  'external/brotli',
  'external/jbig2',
  'external/openjpeg',
  'external/qcms',
)
if (!isCheckoutCurrent) {
  await git('fetch', '--quiet', '--depth=1', '--filter=blob:none', 'origin', 'tag', tag)
  await git('checkout', '--quiet', tag)
}

async function isCheckoutAtTag() {
  // A missing or interrupted checkout has no commit to describe.
  try {
    if ((await git('describe', '--tags', '--exact-match')) !== tag) return false
    return !(await git('status', '--porcelain'))
  } catch {
    return false
  }
}

async function git(...args: string[]) {
  const { stdout } = await execFileAsync('git', ['-C', sourceDir, ...args])
  return stdout.trim()
}
