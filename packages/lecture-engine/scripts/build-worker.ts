/**
 * Bundle the render worker (engine, MathJax with the TeX font, canvas renderer, embedded handwriting font) into one
 * ES module, `dist/lecture-worker.js`, for Blob-URL workers. Run: node scripts/build-worker.ts
 */
import { build } from 'vite'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { readFileSync, statSync } from 'node:fs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const texFont = join(root, 'node_modules', '@mathjax', 'mathjax-tex-font', 'mjs')

await build({
  root,
  configFile: false,
  logLevel: 'warn',
  resolve: {
    // Ship one math font: MathJax's default-font import resolves to the TeX font the provider uses.
    alias: [{ find: /^#default-font\/(.*)$/u, replacement: `${texFont.replace(/\\/gu, '/')}/$1` }],
  },
  build: {
    outDir: join(root, 'dist'),
    emptyOutDir: false,
    target: 'es2022',
    minify: true,
    sourcemap: false,
    lib: { entry: join(root, 'src', 'worker', 'entry.ts'), formats: ['es'], fileName: () => 'lecture-worker.js' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
const file = join(root, 'dist', 'lecture-worker.js')
const size = statSync(file).size
console.log(JSON.stringify({ file, bytes: size, gzip: gzipSync(readFileSync(file)).length }))
