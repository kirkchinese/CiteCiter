import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(fileURLToPath(import.meta.url))
const texFont = join(root, '..', 'node_modules', '@mathjax', 'mathjax-tex-font', 'mjs').replace(/\\/gu, '/')

export default defineConfig({
  root,
  base: './',
  resolve: { alias: [{ find: /^#default-font\/(.*)$/u, replacement: `${texFont}/$1` }] },
  server: { port: 5193, strictPort: true, fs: { allow: [join(root, '..')] } },
  preview: { port: 5194, strictPort: true },
  build: { outDir: join(root, '..', '..', '..', '.work', 'engine', 'demo-dist'), emptyOutDir: true, target: 'es2022' },
})
