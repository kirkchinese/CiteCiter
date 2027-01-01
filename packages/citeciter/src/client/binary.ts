/**
 * A binary Remote result as bytes. DSH up to 0.4.0 hands browser code a `Uint8Array`, DSH 0.4.1 a `Blob`; the shape
 * decides, never a version number.
 */
export async function bytesOf(value: Uint8Array | Blob): Promise<Uint8Array> {
  return value instanceof Blob ? new Uint8Array(await value.arrayBuffer()) : value
}
