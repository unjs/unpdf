import type { Plugin } from 'rolldown'
import { runInNewContext } from 'node:vm'
import { createDirPattern, withInjections } from './utils'

const RAW_IMPORT_NAME = 'unpdfRawImport'
const PREPROCESSOR_TOKEN_PATTERN = /\b(?:PDFJSDev|__\w+_import__)\b/

/**
 * Stands in for PDF.js' `babelPluginPDFJSPreprocessor`; Rolldown's minifier
 * folds the constant branches this leaves behind.
 */
export function preprocessPDFJS({
  pdfjsDir,
  defines,
  rawImportModule,
}: {
  pdfjsDir: string
  defines: Record<string, unknown>
  rawImportModule: string
}): Plugin {
  const evaluate = (expression: string) => runInNewContext(expression, { ...defines })

  return {
    name: 'pdfjs-serverless:preprocess',
    options(inputOptions) {
      return withInjections(inputOptions, { [RAW_IMPORT_NAME]: [rawImportModule, 'rawImport'] })
    },
    transform: {
      filter: { id: createDirPattern(pdfjsDir), code: PREPROCESSOR_TOKEN_PATTERN },
      handler(code, id) {
        const preprocessedCode = code
          .replaceAll('typeof PDFJSDev', '"object"')
          .replace(/PDFJSDev\.test\(\s*"([^"]+)"\s*\)/g, (_, expression: string) =>
            String(Boolean(evaluate(expression))),
          )
          .replace(/PDFJSDev\.eval\(\s*"([^"]+)"\s*\)/g, (_, expression: string) =>
            JSON.stringify(evaluate(expression)),
          )
          .replace(/\b__raw_import__\(/g, `${RAW_IMPORT_NAME}(`)
          .replace(/\b__eager_import__\(/g, 'import(')

        const leftover = PREPROCESSOR_TOKEN_PATTERN.exec(preprocessedCode)
        if (leftover) {
          throw new Error(
            `[pdfjs-serverless] ${id} uses \`${leftover[0]}\` in a form the preprocessor does not handle.`,
          )
        }

        return { code: preprocessedCode, map: null }
      },
    },
  }
}
