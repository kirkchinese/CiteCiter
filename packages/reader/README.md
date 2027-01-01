# @citeciter/reader

PDF and UTF-8 reading components for Citer, independent of DSH and Cordis. The host owns file access, immutable editions, authorization, persistence, the toolbar and model calls. Opening, selecting, cropping and searching here never contact a model.

## Evidence and search

`@citeciter/reader` exports the shared types and strict Zod schemas, `PDF_PROJECTION`, `FLOW_PROJECTION`, `anchor`, `pagePart`, `flowPart`, `validateAnchor`, `reanchor`, `indexShard`, `find`, `buildFlow` and `flowCoordinates`. Parse wire and file inputs. Bind each lookup and index to one immutable edition and projection. A label, anchor or search cursor is never a grant.

Use `@citeciter/reader/wire` for schema registration without pulling the Markdown parser into the initial browser bundle.

Pages are one-based. Boxes are unrotated top-left UV. Quote offsets are half-open UTF-16 within a page or raw flow block. `validateAnchor` discards client labels and CFIs. Resolve labels from trusted `PdfInfo`. Quoted boxes are bounded highlight hints, never image permissions. Only an explicit region without a quote carries a crop. Empty or ≥98%-area regions require `allowWholePage`. Keep relocation context out of model-visible text. `reanchor` refuses changed bytes and ambiguous or missing matches.

`find(store, {units, section?}, query, cursor?)` accepts only pre-authorized units. Pass the returned `next` unchanged to continue within the same scope, query and `IndexStore.snapshot`. The host must bind it to the user and grant. `indexed` includes `noText`; only `failed` and `pending` make `partial` true. Literal search maps case folds, ligatures and soft wraps to canonical spans. Ranked search uses BM25 and CJK bigrams. `MemoryIndex` is for small inputs and tests. A disk store should cache folded text or prefilter literal matches before loading individual shards. Change `snapshot` with every relevant index change.

## Node extraction and packaging

`@citeciter/reader/node` provides `await openPdf(pathOrBytes, options)` → `{info, projectionId, page(n), close()}`. Use a trusted frozen path to avoid byte copies. Serialize foreground and background pulls because the extractor rejects concurrent requests. `backgroundPages` yields after each page and adds a rest. Always `await close()` in `finally`. `PdfExtractError.code` distinguishes bad input, stale runtime, denied extraction, page errors, memory pressure, cancellation and timeout. A timeout terminates the extractor; mark the gap and reopen if needed.

Use `isolation: 'process'` for imported PDFs. It forks the worker entry with a 128 MiB old-generation heap cap and checks process RSS every 100 ms only while a request is active (default `rssLimitMb: 320`). `execPath` defaults to `process.execPath`; `env` defaults to an empty environment. Electron hosts can pass a Node-capable executable and `{ ELECTRON_RUN_AS_NODE: '1' }`. `signal` and `timeoutMs` (default 15,000 per operation) stop the whole child. The lighter default `'thread'` mode shares the host process. Neither mode is an OS sandbox or a hard native-memory limit.

Build `@citeciter/reader/worker` as a separate Node ESM entry, bundling `zod` and `@noble/hashes`. For packaged JS pass its `workerUrl` (file URL) and `assets` (absolute local path to the tree below). `pdfUrl` and `pdfWorkerUrl` can override the two local module URLs. The Node 24 source workspace resolves these paths automatically. No `node_modules` TypeScript execution, native canvas, PDF.js viewer UI, source maps or package manifest is needed in the deployed worker tree.

Copy this subset of `pdfjs-dist@6.3.289` only. The sizes include the licenses. Keep the binary tree unchanged: the worker checks its digest and both engines verify the PDF.js version before projecting text.

| Path under `assets` | Files | Bytes | Use |
| --- | ---: | ---: | --- |
| `legacy/build/pdf.min.mjs` | 1 | 518,555 | Node display library |
| `legacy/build/pdf.worker.min.mjs` | 1 | 1,317,034 | Node parser and browser worker source |
| `cmaps/` | 169 | 1,167,747 | Packed Adobe CMaps and license |
| `standard_fonts/` | 16 | 798,046 | PFB, TTF and licenses |
| `wasm/` | 13 | 1,545,074 | WASM, JS fallbacks and licenses |
| `LICENSE` | 1 | 10,174 | PDF.js license |
| Total | 201 | 5,356,630 | Shared offline tree |

The client bundler embeds `legacy/build/pdf.mjs` (1,047,456 input bytes) into a lazy browser chunk; do not copy a second display module. Browser `assets` is a required `BrowserPdfAssets` object, not a URL. Provide `version: PDF_ASSET_VERSION`, `workerSource` (the matching worker string or a callback accepting `AbortSignal` and resolving that string) and `fetchBinary(kind, filename, signal)` returning a `Uint8Array` from `cmaps`, `standard_fonts` or `wasm`. Resolve only allowlisted distribution files. The host can use a lazy text module, local URL or authorized binary RPC; no bundler-specific loader is required by the library. CSP must allow Blob module workers. Only the demo uses Vite's raw import.

## React 19

Import `PdfViewer` or `FlowViewer` from `@citeciter/reader/react` and load `@citeciter/reader/reader.css` once. Give the parent a bounded height. Both views take `edition`, `target` (`{revision, anchor}`, `{revision, place}` or `{revision, unit}`), `onSelection`, `onVisible`, `onPlace`, `onFind` and `onError`. Increment the navigation revision for each jump. Save places per edition, not per tab title.

For PDF supply the required `assets` above, plus `source: {length, rendition, read(offset, length, signal)}`. Inline objects are safe. Recheck the requested version on each read and retry transient failures in the adapter; a failed window closes the reader. Set `active={false}` on hidden tabs. Drive `zoom` (`'fit'` or 0.25–5), `rotation` (quarter turns in degrees) and `region` externally. `onInfo` reports internal bookmarks and optional printed labels. `resolvePage` rejects ambiguous labels. `onTextError` identifies pages still visible without usable text. `onCrop` returns a PNG preview and its image-UV to page-UV affine transform. Drag, or use arrows, Shift+arrows and Enter. Prefer a crop for scans, complex equations and suspect extraction order.

For authorized on-demand image jobs pass a stable `onRenderer` callback. It receives `(page, box, detail, signal) => Promise<Crop>` while the viewer is live and `undefined` on disposal. This renders from the original without changing location or mounting that page. The host must authorize the exact request and validate received image bytes.

For flow pass `book: buildFlow(decoded, 'markdown' | 'text')`. Parse off the UI hot path. `book.unit(i)` is a cheap identifier and `book.shard(i)` is raw evidence without AST nodes. A selection yields one continuous raw span per selected block, including intervening markup. Keep `renderMath(tex, display)` stable and bounded, with no trusted commands or external fetches. HTML is inert. Markdown over 1 Mi UTF-16 units or with an over-16-Ki block falls back to source lines. Fatal UTF-8 decoding skips an initial BOM and preserves original line endings.

## Limits and development

PDF: 128 MiB, 2,000 pages, 16,384 text items and 262,144 UTF-16 units per page. No password-required or copy-restricted PDFs or OCR. Transport starts with 256 KiB chunks and permits two 1 MiB reads in flight. Range loading does not bound decoder memory. Text: 16 MiB and 250,000 rows. Normal views mount up to five PDF rows, 100 Markdown blocks or 300 lines plus a pinned selection origin. The serial raster queue caps owned canvases per JS realm at 12 MP, reserving 2 MP for a crop. View rasters target ≤2 MP each, overview thumbnails ≤1 MP total, crops ≤2 MiB PNG. These limits exclude the compositor, GPU and internal decoder buffers.

Run `pnpm typecheck`, `pnpm test`, `pnpm test:edge` (requires Edge) or `pnpm demo` in this package. The demo synthesizes a 1,000-page PDF, Markdown and plain text. Enter a physical page or prefix a printed label with `:`. No private document is needed.
