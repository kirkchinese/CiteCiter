/**
 * Random v4 UUID for an id made in the browser. `crypto.randomUUID` exists only in a secure context: on a page opened
 * over plain http from another machine the reader, imports, runs of marks and code lectures all threw on the click.
 * `getRandomValues` exists everywhere.
 * @returns the UUID string.
 */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = bytes[6]! & 15 | 64
  bytes[8] = bytes[8]! & 63 | 128
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/u, '$1-$2-$3-$4-')
}
