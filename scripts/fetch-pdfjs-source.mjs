// @ts-check
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

// The PDF.js release whose `pdfjs-dist` the repo installs, so that the bundle
// and the shipped declarations stay one version.
const { version } = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../node_modules/pdfjs-dist/package.json'), 'utf8'),
)
const tag = `v${version}`
const sourceDir = resolve(import.meta.dirname, '../vendor/pdf.js')

const git = (/** @type {string[]} */ ...args) =>
  execFileSync('git', ['-C', sourceDir, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim()

const isCheckoutCurrent = isCheckoutAtTag()

if (!isCheckoutCurrent) {
  if (existsSync(sourceDir))
    console.info(
      `Replacing the PDF.js checkout in vendor/pdf.js with ${tag}, discarding any local changes there.`,
    )
  rmSync(sourceDir, { recursive: true, force: true })
  execFileSync('git', ['init', '--quiet', sourceDir])
  git('remote', 'add', 'origin', 'https://github.com/mozilla/pdf.js.git')
}
// The bundle needs only the library sources and the decoders they import, which
// spares the test PDFs that make up most of the repository. Cone mode adds the
// root files, `LICENSE` among them. A current checkout takes the list too, in
// case it changed.
git(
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
  git('fetch', '--quiet', '--depth=1', '--filter=blob:none', 'origin', 'tag', tag)
  git('checkout', '--quiet', tag)
}

function isCheckoutAtTag() {
  // A missing or interrupted checkout has no commit to describe.
  try {
    return git('describe', '--tags', '--exact-match') === tag && !git('status', '--porcelain')
  } catch {
    return false
  }
}
