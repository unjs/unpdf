import antfu from '@antfu/eslint-config'

const config: ReturnType<typeof antfu> = antfu({
  stylistic: false,
}).append(
  {
    rules: {
      // Ignore rules clashing with Oxfmt
      'unicorn/number-literal-case': 'off',
    },
  },
  {
    files: ['src/pdfjs-serverless/index.mjs'],
    rules: {
      'unused-imports/no-unused-imports': 'off',
    },
  },
)

export default config
