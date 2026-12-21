import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'vite'
import { openPdf } from '../src/node.ts'
import { book } from './book.ts'

test('standalone ESM extractor runs with only the published subset of the distribution', async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, 'citer-reader-'))
  const assets = join(root, 'pdfjs')
  try {
    const installed = dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')))
    for (const item of ['legacy/build/pdf.min.mjs', 'legacy/build/pdf.worker.min.mjs', 'cmaps', 'standard_fonts', 'wasm', 'LICENSE']) {
      await cp(join(installed, item), join(assets, item), { recursive: true })
    }
    const worker = fileURLToPath(new URL('../src/worker.ts', import.meta.url))
    await build({ configFile: false, logLevel: 'error', ssr: { noExternal: true },
      build: { ssr: worker, target: 'node24', outDir: root, emptyOutDir: false,
        rolldownOptions: { output: { format: 'es', entryFileNames: 'reader-worker.mjs' } } } })
    const path = join(root, 'fixture.pdf')
    await writeFile(path, await book(8))
    const options = { assets, workerUrl: pathToFileURL(join(root, 'reader-worker.mjs')), isolation: 'process' } as const
    const pdf = await openPdf(path, options)
    try {
      assert.equal(pdf.info.pageCount, 8)
      assert.match((await pdf.page(2)).text, /中文教/u)
    } finally { await pdf.close() }
    await writeFile(join(assets, 'cmaps/broken.bcmap'), 'stale')
    await assert.rejects(openPdf(path, options), { code: 'INCOMPATIBLE_RUNTIME' })
  } finally {
    assert.equal(dirname(resolve(root)), resolve(cache))
    await rm(root, { recursive: true, force: true })
  }
})
