import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { validateAnchor } from '../src/anchor.ts'
import { PDF_PROJECTION, type Anchor, type Edition } from '../src/model.ts'
import { openPdf } from '../src/node.ts'
import type { PdfRenderer } from '../src/react.ts'

declare global {
  interface Window {
    probe: {
      selections: number; selection: Anchor | null; errors: string[]; renderer?: PdfRenderer; owed?: boolean
      stats(): { busy: boolean; pending: number; pixels: number; peak: number }
    }
  }
}

const server = await createServer({ root: fileURLToPath(new URL('../demo/', import.meta.url)),
  server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
try {
  await server.listen()
  const url = server.resolvedUrls!.local[0]!
  const response = await fetch(new URL('/study.pdf', url))
  const bytes = new Uint8Array(await response.arrayBuffer())
  const hash = response.headers.get('etag')!.slice(1, -1)
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const pdf = await openPdf(bytes, { isolation: 'process' })
    try {
      const page = await browser.newPage({ viewport: { width: 1160, height: 900 }, deviceScaleFactor: 2 })
      let workers = 0
      const errors: string[] = []
      page.on('pageerror', e => errors.push(e.message))
      page.on('worker', () => workers++)
      await page.goto(url)
      const ready = async (number: number) => {
        await page.locator(`[data-page="${number}"] [data-run]`).first().waitFor()
        await page.waitForFunction(() => !window.probe.stats().busy && !window.probe.stats().pending)
      }
      const jump = async (number: number) => {
        await page.getByLabel('Jump').fill(String(number))
        await page.getByRole('button', { name: 'Go', exact: true }).click()
        await ready(number)
      }
      await ready(1)
      await page.evaluate(() => { document.documentElement.lang = 'zh-CN' })
      const latinWidth = await page.locator('[data-page="1"] [data-run]:has-text("simple oscillator")').first().evaluate(node =>
        node.getBoundingClientRect().width / node.closest('[data-page]')!.getBoundingClientRect().width)
      assert(latinWidth > 0.34 && latinWidth < 0.37, 'the host locale must not change the PDF font metrics')
      const onDemand = await page.evaluate(async () => {
        const crop = await window.probe.renderer!(518, [0.1, 0.2, 0.5, 0.6], 'overview', new AbortController().signal)
        return { page: crop.anchor.parts[0], type: crop.blob.type, width: crop.width, height: crop.height }
      })
      assert.deepEqual(onDemand.page, { kind: 'page', page: 518, boxes: [[0.1, 0.2, 0.5, 0.6]] })
      assert.equal(onDemand.type, 'image/png')
      assert(Math.max(onDemand.width, onDemand.height) <= 1024)
      assert.equal(await page.locator('[data-page="518"]').count(), 0)
      await jump(997)
      assert.deepEqual(await page.locator('[data-page]').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-page'))), ['996', '997', '998'])
      await jump(3)
      await jump(2)
      const select = async (selector: string) => page.locator(selector).first().evaluate(node => {
        const range = new Range()
        range.selectNodeContents(node)
        const selection = window.getSelection()!
        selection.removeAllRanges(); selection.addRange(range)
        const before = window.probe.selections
        node.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
        node.dispatchEvent(new KeyboardEvent('keyup', { key: 'Control', bubbles: true }))
        if (window.probe.selections !== before + 1) throw new Error('Expected one selection event')
        return window.probe.selection!
      })
      const cjk = await select('[data-page="2"] [data-run]:has-text("中文教材")')
      const edition: Edition = { schema: 2, documentId: cjk.documentId, revision: hash, rendition: hash, title: 'Fixture',
        format: 'pdf', layout: 'fixed', pageCount: pdf.info.pageCount, projectionId: PDF_PROJECTION,
        bytes: bytes.length, importedAt: 0, outlineState: 'embedded' }
      await validateAnchor(cjk, edition, n => pdf.page(Number(n)))
      assert.equal(cjk.parts[0]?.quote?.exact, '中文教材')
      for (let i = 0; i < 34; i++) {
        await page.locator('.cr-reader').evaluate(el => { el.scrollTop += 925 })
        await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => done())))
      }
      await jump(997)
      assert.equal(workers, 1, 'inline byte sources must not reopen the worker')
      assert((await page.evaluate(() => window.probe.stats().peak)) <= 12_000_000)
      // PDF.js never answers what it still owes a closed document. The queue all documents share must go on all the same.
      await page.evaluate(() => {
        const send = Worker.prototype.postMessage as (this: Worker, message: unknown, transfer?: Transferable[]) => void
        Worker.prototype.postMessage = function (this: Worker, message: { action?: string; data?: { pageIndex?: number } }, transfer?: Transferable[]) {
          const again = message.action === 'GetOperatorList' && message.data?.pageIndex === 499 && document.querySelector('[data-page="500"] canvas')
          if (again) { window.probe.owed = true; Worker.prototype.postMessage = send as Worker['postMessage']; return }
          send.call(this, message, transfer ?? [])
        } as Worker['postMessage']
      })
      await page.getByLabel('Jump').fill('500')
      await page.getByRole('button', { name: 'Go', exact: true }).click()
      await page.waitForFunction(() => window.probe.owed)
      await page.getByRole('button', { name: 'Close', exact: true }).click()
      await page.getByRole('button', { name: 'Reopen', exact: true }).click()
      await ready(499)
      await page.getByLabel('Format').selectOption('markdown')
      await page.locator('.katex').first().waitFor()
      assert.equal(await page.evaluate(() => window.probe.renderer === undefined), true)
      const rich = await select('.cr-block:has-text("Before")')
      assert.equal(rich.parts.length, 1)
      assert.equal(rich.parts[0]?.quote?.exact, 'Before ' + '**force** [law](#definition) `k` '.repeat(20) + 'after.')
      const table = await select('.cr-block table')
      assert.equal(table.parts.length, 1)
      assert.equal(table.parts[0]?.quote?.exact, 'Term|Meaning|\n|-|-|\n|F|Force|\n|k|Stiffness')
      assert.equal((await select('.katex')).parts[0]?.quote?.exact, '$E = kx^2/2$')
      assert.equal(await page.evaluate(() => window.probe.stats().pixels), 0)
      assert.deepEqual([...errors, ...await page.evaluate(() => window.probe.errors)], [])
    } finally { await pdf.close() }
  } finally { await browser.close() }
} finally { await server.close() }
