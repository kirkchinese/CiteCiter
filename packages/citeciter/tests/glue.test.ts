import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLOSING, OPENING, touching } from '../src/client/ui/glue.ts'

test('a formula takes the punctuation runs that touch it, and nothing else', () => {
  assert.equal(touching('；对角线下方', CLOSING, false), 1)
  assert.equal(touching('），以及', CLOSING, false), 2)
  assert.equal(touching(', and', CLOSING, false), 1)
  assert.equal(touching(' 与', CLOSING, false), 0)
  assert.equal(touching('读这张表（', OPENING, true), 1)
  assert.equal(touching('见 “（', OPENING, true), 2)
  assert.equal(touching('为 ', OPENING, true), 0)
  assert.equal(touching('', OPENING, true), 0)
})
