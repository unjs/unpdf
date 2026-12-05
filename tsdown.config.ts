import type { UserConfig } from 'tsdown'
import { defineConfig } from 'tsdown'

const config: UserConfig[] = defineConfig([
  {
    entry: ['src/index.ts'],
    format: 'esm',
    platform: 'node',
    dts: true,
    clean: false,
    deps: {
      neverBundle: [
        'unpdf/pdfjs',
        // Resolved by the consumer, which picks the decoder variant by condition.
        '#pdfjs-decoders',
        '@napi-rs/canvas',
      ],
    },
  },
  {
    // `pdfjs.rolldown.config.ts` builds the module.
    entry: { pdfjs: 'src/pdfjs-types.ts' },
    format: 'esm',
    clean: false,
    dts: { dtsOnly: true },
    deps: { alwaysBundle: [/^pdfjs-dist/], onlyBundle: [/^pdfjs-dist/] },
  },
])

export default config
