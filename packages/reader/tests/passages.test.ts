import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { PDF_PROJECTION, locatePassage, pageLayout, textHash, validateAnchor, type Edition, type PageShard } from '../src/index.ts'
import { openPdf } from '../src/node.ts'
import { book } from './book.ts'

const edition: Edition = { schema: 2, documentId: 'dd172190-a0a5-463b-a202-6f6658ffc3dc', revision: 'a'.repeat(64),
  rendition: 'a'.repeat(64), title: 'Example', layout: 'fixed', format: 'pdf', bytes: 4096, importedAt: 0,
  pageCount: 10, projectionId: PDF_PROJECTION, outlineState: 'none' }

test('a measured PDF page uses its real proportional advances without changing the ordinary projection', async () => {
  const pdf = await openPdf(await book(5), { isolation: 'process' })
  try {
    const plain = await pdf.page(1), page = await pdf.page(1, true)
    assert.equal(plain.textHash, page.textHash)
    const { lines } = pageLayout(page)
    const line = lines.find(row => row.text.includes('simple oscillator'))!
    const value = locatePassage(edition, page, lines, [line.number], 'simple oscillator')
    assert.equal(value.estimated, false)
    const anchor = await validateAnchor(value.anchor, edition, () => plain), part = anchor.parts[0]!
    assert(part.kind === 'page' && part.boxes[0]![0] > line.box[0] + .05 && part.boxes[0]![2] < line.box[2])
    assert.equal(part.quote?.exact, 'simple oscillator')
    assert.throws(() => locatePassage(edition, page, lines, [line.number + 1], 'simple oscillator'), /Quote not found/u)
  } finally { await pdf.close() }
})

test('column ordering and ligature folding do not widen a quote across interleaved text in a second column', async () => {
  const rows = ['An efﬁ-', 'Unrelated right', 'cient operation', 'Other numbers', 'End of column', 'Footer right']
  const text = rows.join('\n') + '\n'
  let offset = 0
  const page: PageShard = { page: 1, text, textHash: textHash(text), quality: 'suspect', rotate: 0, userUnit: 1, view: [0, 0, 600, 800],
    runs: rows.map((line, i) => {
      const x = i % 2 ? .54 : .1, y = .1 + Math.floor(i / 2) * .04
      const start = offset, end = start + line.length; offset = end + 1
      return { item: i, dir: 'ltr', start, end, eol: true, box: [x, y, x + .32, y + .02] }
    }) }
  const { columns, lines } = pageLayout(page)
  assert.equal(columns.length, 2)
  assert.deepEqual(lines.map(l => l.text), [rows[0], rows[2], rows[4], rows[1], rows[3], rows[5]])
  const value = locatePassage(edition, page, lines, [1, 2], 'An efficient operation')
  const checked = await validateAnchor(value.anchor, edition, () => page)
  assert.deepEqual(checked.parts.map(p => p.quote?.exact), [rows[0], rows[2]])
  assert.throws(() => locatePassage(edition, page, lines, [0, 2], 'An efficient operation'), /Invalid line/u)
})
