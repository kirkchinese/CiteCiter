import { cp } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { build, type InlineConfig, type TsdownPlugin } from 'tsdown'

/** DSH's module loader cannot resolve foreign module URLs. Citer always passes PDFWorker an explicit Blob port. */
const onlyLocalWorker: TsdownPlugin = {
  name: 'citeciter-pdf-port-only',
  transform(code, id) {
    if (!id.replaceAll('\\', '/').endsWith('/pdfjs-dist/legacy/build/pdf.mjs')) return null
    const next = code
      .replace(/this\._createCDNWrapper = url => \{[\s\S]*?\n    \};/u, 'this._createCDNWrapper = () => { throw new Error("External PDF workers are disabled"); };')
      .replace(/const worker = await import\([\s\S]*?this\.workerSrc\);\s*return worker\.WorkerMessageHandler;/u, 'throw new Error("A PDF worker port is required");')
      .replaceAll('const require = process.getBuiltinModule("module").createRequire(import.meta.url);', '')
      .replaceAll('require("@napi-rs/canvas")', 'undefined')
    if (!next.includes('A PDF worker port is required') || !next.includes('External PDF workers are disabled')) throw new Error('Unexpected PDF.js worker adapter')
    return next
  },
}

export function readerClient(config: InlineConfig): InlineConfig {
  // Type-only JSDoc imports in mdast must not be mistaken for runtime import() calls by the module-loader check.
  return { ...config, plugins: [onlyLocalWorker, config.plugins ?? []],
    outputOptions: { ...config.outputOptions, comments: { jsdoc: false } } }
}

/** The isolated child has no plugin loader. Inline its JS dependencies and keep the PDF.js tree byte-identical. */
export async function buildReader(root: string, lib: string): Promise<void> {
  const resolve = createRequire(import.meta.url).resolve
  await build({
    config: false, cwd: root, entry: { 'reader-worker': resolve('@citeciter/reader/worker'), 'reader-index': join(root, 'src/host/reader/index-worker.ts') },
    outDir: lib, format: 'esm', platform: 'node', target: 'node22', tsconfig: false,
    clean: false, dts: false, sourcemap: false, minify: true, fixedExtension: false, logLevel: 'warn',
    deps: { alwaysBundle: specifier => specifier.startsWith('node:') ? undefined : true },
    outputOptions: { entryFileNames: '[name].js', chunkFileNames: 'reader-shared-[name].js' },
  })
  const source = dirname(resolve('pdfjs-dist/package.json'))
  for (const name of ['legacy/build/pdf.min.mjs', 'legacy/build/pdf.worker.min.mjs', 'cmaps', 'standard_fonts', 'wasm', 'LICENSE']) {
    await cp(join(source, name), join(lib, 'pdfjs', name), { recursive: true })
  }
}
