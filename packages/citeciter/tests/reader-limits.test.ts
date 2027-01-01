import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dictionaries } from '../src/client/reader/locale.ts'
import { PDF_LIMITS, pdfLimit } from '../src/client/reader/presentation.ts'

test('a document the Host refuses names its reason in both languages', () => {
  assert.equal(pdfLimit(new Error('PDF_PAGE_LIMIT: 6012 pages')), 'PDF_PAGE_LIMIT')
  assert.equal(pdfLimit({ message: 'PDF_ENCRYPTED' }), 'PDF_ENCRYPTED')
  assert.equal(pdfLimit(undefined), undefined)
  assert.equal(pdfLimit('PDF_DAMAGED'), 'PDF_DAMAGED')
  assert.equal(pdfLimit(new Error('Connection lost')), undefined)
  for (const code of PDF_LIMITS) {
    assert.ok(dictionaries.en[code].length > 10)
    assert.ok(dictionaries.zh[code].length > 5)
  }
})
