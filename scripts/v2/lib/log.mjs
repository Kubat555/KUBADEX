// Console output of the build.
import { performance } from 'node:perf_hooks'

/** An expected failure (missing source, missing tool, bad flag): printed as a message, without a stack. */
export class BuildError extends Error {}

export function log(msg) {
  console.log(msg)
}

export function warn(msg) {
  console.warn(`  ! ${msg}`)
}

/** Runs one phase with a header line and its duration. */
export async function phase(name, fn) {
  log(`== ${name}`)
  const t0 = performance.now()
  const result = await fn()
  log(`== ${name} done in ${((performance.now() - t0) / 1000).toFixed(1)} s`)
  return result
}
