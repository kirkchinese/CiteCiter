import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAX_QUOTE, quoted } from '../../src/client/entry/quote.ts'

test('a quote longer than 20 000 characters is cut there and the user is told; a shorter one is whole', () => {
  let told = 0
  const whole = '这是一段中文回答。'.repeat(2000)
  assert.equal(whole.length, 18_000)
  assert.equal(quoted(whole, () => told++), whole)
  assert.equal(told, 0, 'counted in characters: 54 000 bytes of Chinese are not cut')
  const long = `${'长'.repeat(MAX_QUOTE - 1)}😀尾`
  const cut = quoted(long, () => told++)
  assert.equal(told, 1)
  assert.equal(cut, '长'.repeat(MAX_QUOTE - 1), 'never half a surrogate pair')
})
