import type { PDFDocumentProxy, PDFPageProxy, TextContent, TextItem, TextStyle } from 'pdfjs-dist/types/src/display/api.d.ts'
import { MAX_PAGES, MAX_RUNS, MAX_TEXT, PDFJS_VERSION, PDF_ASSET_VERSION, PageShardSchema, PdfInfoSchema, type Box, type OutlineNode, type PageShard, type PdfInfo, type PdfView, type Run } from './model.ts'
import { boundary, textHash } from './text.ts'
import { checkGlyphs } from './glyphs.ts'

/** Keep extraction options in lockstep with PDF_PROJECTION and the offline resources. Never use system fonts. */
export const pdfOptions = {
  enableXfa: false, useWorkerFetch: false, maxImageSize: 16_000_000, canvasMaxAreaInBytes: 16_000_000,
  cMapPacked: true, stopAtErrors: true, useSystemFonts: false, disableAutoFetch: true, disableStream: true,
}

export function checkPdfVersion(library: string, assets: string | undefined): void {
  if (library !== PDFJS_VERSION || assets !== PDF_ASSET_VERSION) throw new Error('Incompatible PDF.js runtime or offline assets')
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  return text.slice(0, boundary(text, max) ? max : max - 1)
}

export class CopyRestrictedError extends Error {}
export class PageLimitError extends Error {}

export async function checkPdf(doc: PDFDocumentProxy, copyPermission: number): Promise<void> {
  if (doc.numPages > MAX_PAGES) throw new PageLimitError(`PDF_PAGE_LIMIT: maximum ${MAX_PAGES} pages`)
  if (doc.numPages < 1) throw new Error('Invalid page count')
  const permissions = await doc.getPermissions()
  if (permissions && !permissions.has(copyPermission)) throw new CopyRestrictedError('PDF copying is restricted')
}

/** Resolve internal destinations only; broken bookmarks must not prevent opening the page. */
export async function pdfInfo(doc: PDFDocumentProxy): Promise<PdfInfo> {
  type Entry = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>[number]
  const labels = await doc.getPageLabels().catch((_missingLabels: unknown) => null)
  const outline: OutlineNode[] = []
  let left = 4096
  async function visit(entries: Entry[], depth: number, parent?: string) {
    if (depth > 32) return
    for (const entry of entries) {
      if (--left < 0) break
      let id = parent
      try {
        const dest = typeof entry.dest === 'string' ? await doc.getDestination(entry.dest) : entry.dest
        const ref = dest?.[0]
        if (ref !== undefined && ref !== null) {
          const first = (typeof ref === 'number' ? ref : await doc.getPageIndex(ref)) + 1
          if (Number.isInteger(first) && first > 0 && first <= doc.numPages && entry.title.trim()) {
            id = `b${outline.length}`
            outline.push({ id, parent, title: truncate(entry.title, 512), first, inferred: false })
          }
        }
      } catch (invalidDestination) { /* Preserve accessible descendants. */ }
      await visit(entry.items, depth + 1, id)
    }
  }
  await visit(await doc.getOutline().catch((_missingOutline: unknown) => []) ?? [], 0)
  return PdfInfoSchema.parse({ pageCount: doc.numPages,
    labels: labels?.length === doc.numPages ? labels.map(s => truncate(s, 128)) : null, outline })
}

export const clamp = (n: number) => Math.min(1, Math.max(0, n))

/** An approximate glyph envelope; the browser captures tighter partial-line rectangles. */
function runBox(item: TextItem, style: TextStyle | undefined, [l, b, r, t]: PdfView): Box | null {
  const [a, d, , , x, y] = item.transform as [number, number, number, number, number, number]
  const angle = Math.atan2(d, a) - (style?.vertical ? Math.PI / 2 : 0)
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const w = Math.abs(style?.vertical ? item.height : item.width)
  const h = Math.abs(style?.vertical ? item.width : item.height) || Math.hypot(a, d)
  const ascend = (style?.ascent || 0.85) * h, descend = (style?.descent || -0.2) * h
  const us: number[] = [], vs: number[] = []
  for (const dx of [0, w || h * 0.1]) for (const dy of [descend, ascend]) {
    us.push(clamp((x + cos * dx - sin * dy - l) / (r - l)))
    vs.push(clamp((t - y - sin * dx - cos * dy) / (t - b)))
  }
  const box: Box = [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)]
  return box[0] < box[2] && box[1] < box[3] ? box : null
}

/** One bounded text stream shared by Node and the browser text layer. */
export async function projectPage(page: PDFPageProxy, signal?: AbortSignal, measure = false): Promise<{ shard: PageShard; content: TextContent }> {
  const view = page.view as PdfView
  const reader = (page.streamTextContent({ disableNormalization: true, includeMarkedContent: false }) as ReadableStream<TextContent>).getReader()
  const content: TextContent = { items: [], styles: Object.create(null), lang: null }
  const runs: Run[] = []
  let text = '', suspect = false
  // PDF.js ignores a cancel without an Error: its worker would go on reading the page and send into the closed stream.
  const cancel = () => { void reader.cancel(new Error('Page no longer needed')).catch((_streamAlreadyClosed: unknown) => undefined) }
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    while (true) {
      signal?.throwIfAborted()
      const { done, value } = await reader.read()
      if (done) break
      Object.assign(content.styles, value.styles)
      content.lang ??= value.lang
      for (const item of value.items) {
        if (!('str' in item)) continue
        if (content.items.length >= MAX_RUNS || text.length + item.str.length + Number(item.hasEOL) > MAX_TEXT)
          throw new Error('Page text budget exceeded')
        const start = text.length, index = content.items.push(item) - 1
        text += item.str
        if (item.str.length) {
          const box = runBox(item, content.styles[item.fontName], view)
          if (box) {
            const previous = runs.at(-1)
            if (previous && (previous.box[1] - box[1] > 0.08 || box[0] - previous.box[2] > 0.2)) suspect = true
            const unreliable = /[\p{Co}\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(item.str)
            if (unreliable) suspect = true
            runs.push({ start, end: text.length, item: index, box, dir: item.dir as Run['dir'], eol: item.hasEOL,
              ...(unreliable && { unreliable: true as const }) })
          } else suspect = true
        }
        if (item.hasEOL) text += '\n'
      }
    }
    signal?.throwIfAborted()
  } catch (error) {
    cancel()
    throw error
  } finally { signal?.removeEventListener('abort', cancel) }
  const audit = await checkGlyphs(page, content, runs, text, measure)
  signal?.throwIfAborted()
  text = audit.text
  suspect ||= audit.suspect || text.trim().length < 12 || /[\u0000\uFFFD\p{Co}]/u.test(text) || !text.isWellFormed()
  const shard = PageShardSchema.parse({
    page: page.pageNumber, view, userUnit: page.userUnit, rotate: page.rotate, text, textHash: textHash(text), runs,
    quality: !text.trim() || audit.scan ? 'no-text' : suspect ? 'suspect' : 'text',
  })
  return { shard, content }
}
