import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PDFDocument, PDFName } from 'pdf-lib'
import { anchor, pagePart, reanchor, validateAnchor } from '../src/anchor.ts'
import { printedSign } from '../src/glyphs.ts'
import { MAX_PAGES, PDF_PROJECTION, PRIOR_PDF_PROJECTION, type Edition } from '../src/model.ts'
import { openPdf } from '../src/node.ts'
import { find, indexShard, MemoryIndex } from '../src/search.ts'
import { textHash } from '../src/text.ts'
import { destination } from '../src/window.ts'

/** The pinned standard Symbol font draws a bar; the deliberately wrong ToUnicode says digit two. */
async function signs() {
  const doc = await PDFDocument.create({ updateMetadata: false })
  const page = doc.addPage(), ctx = doc.context
  const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap
    /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Test def /CMapType 2 def
    1 begincodespacerange <00> <ff> endcodespacerange 1 beginbfchar <2D> <0032> endbfchar
    endcmap CMapName currentdict /CMap defineresource pop end end`
  page.node.setFontDictionary(PDFName.of('Broken'), ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Symbol',
    FirstChar: 45, LastChar: 45, Widths: [833], ToUnicode: ctx.register(ctx.flateStream(cmap)) })))
  page.node.setFontDictionary(PDFName.of('Text'), ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' })))
  page.node.addContentStream(ctx.register(ctx.flateStream('BT /Text 12 Tf 40 440 Td (Estimate B = ) Tj /Broken 12 Tf <2D> Tj /Text 12 Tf (.012, reference = 2.012) Tj ET')))
  return doc.save()
}

test('only a painted numeric sign is corrected; existing annotations are authenticated against the prior projection', async () => {
  const pdf = await openPdf(await signs())
  try {
    const page = await pdf.page(1)
    assert.equal(page.text, 'Estimate B = −.012, reference = 2.012')
    assert.equal(page.quality, 'suspect')
    assert.deepEqual(page.runs.filter(r => r.unreliable).map(r => r.original), ['2'])
    const text = page.text.replace('−', '2'), prior = { ...page, text, textHash: textHash(text) }
    const edition: Edition = { schema: 2, documentId: '44687291-886f-43bc-83df-6ad16fc3497f', title: 'Estimate',
      layout: 'fixed', format: 'pdf', bytes: 1024, importedAt: 0, revision: '1'.repeat(64), rendition: '1'.repeat(64),
      projectionId: PDF_PROJECTION, pageCount: 1, outlineState: 'none' }
    for (const span of [{ start: 9, end: 18 }, { start: 0, end: 8 }, { start: 20, end: 29 }]) {
      const before = anchor({ ...edition, projectionId: PRIOR_PDF_PROJECTION }, [pagePart(prior, span)])
      assert.equal(destination({ edition, target: { anchor: before, revision: 1 } })?.unit, 1)
      assert.equal(destination({ edition, target: { anchor: { ...before, revision: '2'.repeat(64) }, revision: 1 } }), undefined)
      const after = await validateAnchor(before, edition, () => page)
      assert.deepEqual(after, anchor(edition, [pagePart(page, span)]))
      assert.deepEqual(await reanchor(before, edition, () => page), after)
      before.parts[0]!.quote!.textHash = '2'.repeat(64)
      await assert.rejects(validateAnchor(before, edition, () => page), /Quote mismatch/u)
      assert.equal(await reanchor(before, edition, () => page), null)
    }
    const full = new MemoryIndex(), scope = { units: [1] }
    full.put(page)
    for (const query of [{ query: '2.012' }, { query: '−.012' }, { query: 'estimate', mode: 'terms' as const }]) {
      const { add, index } = MemoryIndex.forQuery(query, async () => page)
      add(indexShard(page))
      const result = await find(index, scope, query)
      assert.equal(result.items.length, 1)
      assert.deepEqual(result, await find(full, scope, query))
    }
  } finally { await pdf.close() }
})

test('abstain for curved glyphs, crossed contours, underlines and open paths', () => {
  const bar = [0, .1, .2, 1, .1, .25, 1, .7, .25, 1, .7, .2, 4]
  assert.equal(printedSign(bar), '−')
  assert.equal(printedSign(bar.slice(0, -1)), undefined)
  assert.equal(printedSign(bar.with(3, 2)), undefined)
  assert.equal(printedSign(bar.with(5, .2).with(2, .25)), undefined)
  assert.equal(printedSign(bar.map((v, i) => i % 3 === 2 ? v - .3 : v)), undefined)
  const lt = [0, .7, .03, 1, .7, .07, 1, .155, .3, 1, .7, .53, 1, .7, .57, 1, .1, .32, 1, .1, .28, 4]
  assert.equal(printedSign(lt), '<')
  assert.equal(printedSign(lt.map((v, i) => i % 3 === 1 ? .8 - v : v)), '>')
})

test('a footer over a full-page scan is not searchable; a footer without a scan is preserved', async () => {
  const doc = await PDFDocument.create()
  const png = await doc.embedPng('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
  for (const scale of [1, .2, 0]) {
    const p = doc.addPage([400, 600])
    if (scale) p.drawImage(png, { x: 0, y: 0, width: 400 * scale, height: 600 * scale })
    p.drawText('Publisher notice', { x: 20, y: 15, size: 10 })
  }
  const pdf = await openPdf(await doc.save())
  try {
    const index = new MemoryIndex()
    for (const n of [1, 2, 3]) {
      const page = await pdf.page(n)
      assert.equal(page.quality === 'no-text', n === 1)
      index.put(page)
    }
    const hit = await find(index, { units: [1, 2, 3] }, { query: 'Publisher' })
    assert.deepEqual(hit.items.map(item => item.unit), [2, 3])
    assert.equal(hit.coverage.noText, 1)
  } finally { await pdf.close() }
})

test('page limit rejection is distinct from a broken PDF, including over the worker boundary', async () => {
  const doc = await PDFDocument.create()
  for (let i = 0; i <= MAX_PAGES; i++) doc.addPage([100, 100])
  await assert.rejects(openPdf(await doc.save({ objectsPerTick: 1000 })), { code: 'PAGE_LIMIT' })
  await assert.rejects(openPdf(new Uint8Array([0, 1, 2])), { code: 'OPEN_FAILED' })
})
