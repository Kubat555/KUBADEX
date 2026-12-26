import { createHash } from 'node:crypto'

/** Hex sha256 of a Buffer or string. */
export function sha256(data) {
  return createHash('sha256').update(data).digest('hex')
}

/** First 8 hex chars of sha256: the content hash in hashed file names (`<name>.<hash8>.<ext>`). */
export function sha8(data) {
  return sha256(data).slice(0, 8)
}
