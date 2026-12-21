import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { defineConfig } from 'vite'
import { book } from '../tests/book.ts'

const assets = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))
export default defineConfig({
  server: { host: '127.0.0.1' },
  plugins: [{
    name: 'synthetic-reader-demo',
    async configureServer(server) {
      const bytes = await book()
      const hash = createHash('sha256').update(bytes).digest('hex')
      server.middlewares.use((req, res, next) => {
        const match = /^\/assets\/(cmaps|standard_fonts|wasm)\/([\w-]+\.(?:bcmap|pfb|ttf|wasm|js))$/u.exec(req.url ?? '')
        if (match) {
          createReadStream(join(assets, match[1]!, match[2]!)).on('error', () => { res.statusCode = 404; res.end() }).pipe(res)
          return
        }
        if (req.url !== '/study.pdf') { next(); return }
        res.setHeader('Content-Type', 'application/pdf')
        res.setHeader('ETag', `"${hash}"`)
        res.setHeader('Accept-Ranges', 'bytes')
        res.setHeader('Cache-Control', 'no-store')
        const range = /^bytes=(\d+)-(\d+)$/u.exec(req.headers.range ?? '')
        if (range) {
          const start = Number(range[1]), end = Number(range[2])
          if (start > end || end >= bytes.length) { res.statusCode = 416; res.end(); return }
          res.statusCode = 206
          res.setHeader('Content-Range', `bytes ${start}-${end}/${bytes.length}`)
          res.end(bytes.subarray(start, end + 1)); return
        }
        res.setHeader('Content-Length', bytes.length)
        res.end(req.method === 'HEAD' ? undefined : bytes)
      })
    },
  }],
})
