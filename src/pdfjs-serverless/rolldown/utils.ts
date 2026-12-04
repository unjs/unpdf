import type { InputOptions } from 'rolldown'

export function createDirTest(dir: string): (id: string) => boolean {
  const prefix = `${toPosixPath(dir)}/`
  return (id) => toPosixPath(id).startsWith(prefix)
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
