import test from 'node:test'
import assert from 'node:assert/strict'
import childProcess, { type SpawnOptions } from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { book } from './book.ts'
import { openPdf, PdfExtractError } from '../src/node.ts'
import { PDF_ASSET_VERSION, PDF_PROJECTION, PDFJS_VERSION } from '../src/model.ts'
import { checkPdfVersion } from '../src/pdf.ts'
import { rasters, RenderCleanup, untilAborted } from '../src/raster.ts'
import { textHash } from '../src/text.ts'

test('text-only worker resolves labels, named bookmarks, raw text runs, rotation, CJK and scans', async () => {
  const pdf = await openPdf(await book(10))
  try {
    assert.equal(pdf.projectionId, PDF_PROJECTION)
    assert.deepEqual(pdf.info.labels?.slice(0, 4), ['i', 'ii', '1', '2'])
    assert.deepEqual(pdf.info.outline.map(o => [o.title, o.first]), [['Experiment', 1], ['Appendix', 7]])
    const paper = await pdf.page(1)
    assert.equal(paper.textHash, textHash(paper.text))
    assert.match(paper.text, /F = -k x.*\n/u)
    assert.equal(paper.quality, 'suspect')
    assert.equal(paper.runs.find(r => paper.text.slice(r.start, r.end).includes('Derivation'))!.box[0] > 0.5, true)
    const cjk = await pdf.page(2)
    assert.match(cjk.text, /一二三上下大小/u)
    assert.match(cjk.text, /中文教/u)
    const rotated = await pdf.page(3)
    assert.equal(rotated.rotate, 90)
    assert.equal(rotated.userUnit, 1.25)
    assert.deepEqual(rotated.view, [12, 12, 600, 780])
    assert.equal((await pdf.page(4)).quality, 'no-text')
    await assert.rejects(pdf.page(0), /Invalid page/u)
  } finally { await pdf.close() }
  await assert.rejects(pdf.page(1), /closed/u)
})

test('both PDF.js and offline data must match the projection', () => {
  checkPdfVersion(PDFJS_VERSION, PDF_ASSET_VERSION)
  assert.throws(() => checkPdfVersion(PDFJS_VERSION, undefined), /incompatible/iu)
  assert.throws(() => checkPdfVersion('wrong', PDF_ASSET_VERSION), /incompatible/iu)
  assert.throws(() => checkPdfVersion(PDFJS_VERSION, 'wrong'), /incompatible/iu)
})

test('document maintenance defers cancelled operator lists and never fails a subsequent render', async () => {
  const maintenance = new RenderCleanup()
  let busy = true, cleanups = 0
  const doc = { async cleanup() { cleanups++; throw new Error('Page still rendering') } }
  maintenance.release({ cleanup: () => !busy })
  for (let i = 0; i < 40; i++) await maintenance.beforePaint(doc)
  assert.equal(cleanups, 0)
  busy = false
  await maintenance.beforePaint(doc)
  await maintenance.beforePaint(doc)
  assert.equal(cleanups, 1)
})

test('a call PDF.js never answers ends with its page, and the queue goes on with the next one', async () => {
  const closed = new AbortController(), shown = new AbortController()
  const stuck = rasters.schedule(0, closed.signal, () => untilAborted(new Promise<never>(() => undefined), closed.signal))
  const next = rasters.schedule(0, shown.signal, async () => 'drawn')
  setImmediate(() => { closed.abort() })
  await assert.rejects(stuck, { name: 'AbortError' })
  assert.equal(await next, 'drawn')
  assert.equal(await untilAborted(Promise.resolve('answer'), shown.signal), 'answer')
  await assert.rejects(untilAborted(Promise.reject(new Error('refused')), shown.signal), /refused/u)
  await assert.rejects(untilAborted(Promise.reject(new Error('too late')), closed.signal), { name: 'AbortError' })
})

test('process isolation checks input before spawn, times out, reports crashes and aborts page pulls', async () => {
  const source = await book(8)
  const options = { isolation: 'process', execPath: process.execPath, env: {} } as const
  const code = (expected: string) => (error: unknown) => error instanceof PdfExtractError && error.code === expected
  await assert.rejects(openPdf(new Uint8Array(), { ...options, execPath: 'missing-runtime' }), code('INVALID_INPUT'))
  await assert.rejects(openPdf(source, { ...options, timeoutMs: 1 }), code('TIMED_OUT'))
  await assert.rejects(openPdf(source, { ...options, workerUrl: new URL('./book.ts', import.meta.url) }), code('WORKER_EXIT'))
  const abort = new AbortController()
  const pdf = await openPdf(source, { ...options, signal: abort.signal })
  try {
    const first = pdf.page(1)
    await assert.rejects(pdf.page(2), code('BUSY'))
    await first
    const second = pdf.page(2)
    abort.abort()
    await assert.rejects(second, code('ABORTED'))
    await assert.rejects(pdf.page(3), code('ABORTED'))
  } finally { await pdf.close() }
})

test('malformed, timed-out and cancelled inputs do not hang the worker', async () => {
  const data = new Uint8Array([0])
  await assert.rejects(openPdf(data, { timeoutMs: 1 }), /timed out/u)
  await assert.rejects(openPdf(data))
  const abort = new AbortController()
  const promise = openPdf(data, { signal: abort.signal })
  abort.abort()
  await assert.rejects(promise, /abort/iu)
})

test('the isolated PDF parser never requests a visible console from a GUI host', async t => {
  const fork = t.mock.method(childProcess, 'fork')
  syncBuiltinESMExports()
  try {
    const pdf = await openPdf(await book(4), { isolation: 'process' })
    try {
      assert.equal(fork.mock.callCount(), 1)
      const options = fork.mock.calls[0]!.arguments[2] as SpawnOptions
      assert.equal(options.windowsHide, true)
    } finally { await pdf.close() }
  } finally { fork.mock.restore(); syncBuiltinESMExports() }
})
