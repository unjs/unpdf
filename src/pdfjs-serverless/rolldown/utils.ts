import type { InputOptions } from 'rolldown'

export function createDirPattern(dir: string): RegExp {
  // Hook filters test ids with forward slashes.
  return new RegExp(`^${RegExp.escape(toPosixPath(dir))}/`)
}

export function toPosixPath(path: string): string {
  return path.replaceAll('\\', '/')
}

/** Adds `transform.inject` entries to the input options an `options` hook receives. */
export function withInjections(
  inputOptions: InputOptions,
  injections: Record<string, [string, string]>,
): InputOptions {
  return {
    ...inputOptions,
    transform: {
      ...inputOptions.transform,
      inject: { ...inputOptions.transform?.inject, ...injections },
    },
  }
}
