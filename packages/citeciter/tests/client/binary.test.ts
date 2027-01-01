import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bytesOf } from '../../src/client/binary.ts'
import { DESCRIPTORS } from '../../src/shared/typert.ts'

const decode = (method: string) => {
  const result = DESCRIPTORS.find(descriptor => descriptor.method === method)?.result as { decode?: (value: unknown) => unknown }
  assert(result.decode, `${method} decodes its byte result`)
  return result.decode
}

test('a byte result decodes from a Uint8Array (DSH up to 0.4.0) and from a Blob (DSH 0.4.1)', async () => {
  const read = decode('readerBytes')
  const bytes = new Uint8Array([1, 2, 3])
  assert.equal(read({ data: bytes }), bytes)
  const blob = read({ data: new Blob([bytes]) })
  assert(blob instanceof Blob)
  assert.deepEqual([...await bytesOf(blob)], [1, 2, 3])
  assert.equal(await bytesOf(bytes), bytes)
})

test('a byte result that is neither is still refused', () => {
  assert.throws(() => decode('readerAsset')({ data: 'not bytes' }))
})
