---
name: upgrade-pdfjs
description: Check a `pdfjs-dist` bump for breaking changes and runtime gaps in the serverless bundle.
disable-model-invocation: true
---

# Upgrade PDF.js

The previous version is the `pdfjs-dist` on the fetched `origin/main`. The build and `test:types` fail loudly on most source drift; these steps cover the drift they cannot see.

1. **Read every release in between** on `mozilla/pdf.js`. Check each `[api-major]` and `[api-minor]` entry against `src/*.ts` – a value `unpdf` passes through (`getMeta` returns `info`) changes for users too. List each user-visible change for the PR.
2. **Diff the runtime requirements** of everything the bundle ships – library, worker, and image decoders – between both versions: newly used ES2023+ syntax, built-ins, and web APIs (such as `URL.parse` or iterator helpers), including code that runs at import. Nothing downlevels PDF.js. Count whole call tokens: `getOrInsert(` apart from `getOrInsertComputed(`.
3. **Check support** for each in MDN's browser-compat-data: the oldest Node.js CI tests, Safari, Bun, and Chrome as the stand-in for Cloudflare Workers. A gap → polyfill it in `src/pdfjs-serverless/polyfills.mjs` when the polyfill implements the built-in in full, else route it to `ponyfills.mjs` through `routeToPonyfills`; too large for either → name it in the README's "How It Works" note. Drop each polyfill, ponyfill, and note requirement the new build no longer needs.
4. **Reproduce each new gap**: delete the native API before the bundle evaluates and reach the call site – red without the polyfill or ponyfill, green with it. A ponyfill's fallback joins the `ponyfills` suite in `test/pdfjs.test.ts`.
5. **Diff the seams** between both tags: the values of the `generic` target's defines and aliases in `gulpfile.mjs`, the upstream modules unpdf replaces or extends, and every file PDF.js loads at runtime instead of importing – through `wasmUrl`, `__raw_import__`, or a worker URL – which the bundle serves only as far as `decoders/` and `raw-import.mjs` list it.
6. **Sort each new export**: one that only feeds the viewer layers goes into `viewerExports`, every other one into `src/pdfjs-types.ts`, as does each new `export type` of `pdfjs-dist/types/src/pdf.d.ts`, which no check sees.
7. **Replace every README mention of the old version**, the CDN `cMapUrl` included.

Done when CI is green on the upgrade PR, every gap has a red-to-green run or a line in the README note, every seam change is carried over, every new export and `export type` is sorted, no README line names the old version, and the user-visible changes are listed.
