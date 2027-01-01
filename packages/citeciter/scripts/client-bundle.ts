/**
 * tsdown configuration of Citer's browser bundle, emitting the DSH 0.3 client module contract
 * (`@deepseek-ai/dsh-package-manifest` `client-module.ts`, `dsh-client-modules` README):
 * - `lib/client.js` registers the entry with `window.__ModuleLoader__.load({ id, deps, factory, meta })`, preceded by
 *   the registrations of the chunks the entry requires synchronously;
 * - every source `import()` becomes a package chunk `lib/client.<name>.js`, loaded with `require.async`;
 * - CSS Modules and plain stylesheets reach the page as `meta.stylesheets` text, keyed by package path;
 * - images and fonts become content-revisioned files under `lib/assets/`, referenced through `require.asset`;
 * - `<specifier>?raw` imports a file as a string, for worker sources that a lazy chunk hands to `new Worker`;
 * - only the shared module table stays external; any other DSH value import fails the build.
 */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename, extname, relative, sep } from 'node:path'
import { transform } from 'lightningcss'
import type { InlineConfig, TsdownPlugin } from 'tsdown'

/** Shared module table of a DSH 0.3 page: the shell table, the `ui-react` provided ids and the stage-one rows. */
export const MODULE_TABLE: readonly string[] = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@tanstack/react-virtual',
  'zod',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots/client',
  '@deepseek-ai/dsh-client-ui-primitives/client',
  '@deepseek-ai/dsh-client-ui-dockkit/client',
]

/** Browser-safe DSH layers with no runtime identity to share, which the bundle may inline (as shipped bundles do). */
const INLINE_SAFE = /^@deepseek-ai\/(?:dsh-(?:typert-protocol|error|util-[a-z0-9-]+)|cosmokit)(?:\/|$)/u

/** Files the DSH asset route serves. */
const ASSET_EXTENSIONS = new Set(['.svg', '.png', '.webp', '.jpg', '.jpeg', '.woff2', '.woff', '.ttf', '.otf'])

const CSS_PREFIX = '\0citeciter-css:'
/** Keeps tsdown's CSS guard, which claims ids ending in .css, away from compiled stylesheets. */
const CSS_SUFFIX = '.mjs'
const ASSET_PREFIX = '\0citeciter-asset:'
const RAW_PREFIX = '\0citeciter-raw:'
const RAW_QUERY = '?raw'
/** Placeholder call that the chunk wrapper turns into `require.asset(...)`. */
const ASSET_CALL = '__CITECITER_ASSET__'
/** File name of a package chunk (`dsh-client-modules` `CLIENT_CHUNK_FILE`). */
const CHUNK_FILE = /^client\.[A-Za-z0-9][A-Za-z0-9._-]*\.js$/u

interface Stylesheet {
  /** Package-relative path naming the stylesheet in `meta.stylesheets`. */
  readonly key: string
  /** JavaScript template literal producing the text, with `context.asset()` calls for `url()` references. */
  readonly template: string
}

/** Use forward slashes in keys and hash inputs so Windows and POSIX builds match. */
function slash(path: string): string {
  return path.split(sep).join('/')
}

/** Percent-encode one asset path the way the DSH asset route expects (RFC 3986 reserved marks included). */
function encodeAssetPath(path: string): string {
  return path.split('/').map(segment => encodeURIComponent(segment).replace(/[!'()*]/gu, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)).join('/')
}

/** Escape text for a JavaScript template literal. */
function templateText(text: string): string {
  return text.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${')
}

/** Options of {@link clientBundle}. */
export interface ClientBundleOptions {
  /** Package name: the module id and the asset route segment. */
  readonly id: string
  /** Package root; keys and hashes are relative to it. */
  readonly root: string
  /** Entry source file. */
  readonly entry: string
  /** Output directory. */
  readonly outDir: string
  readonly tsconfig: string
  /** A separate, self-contained viewing page, without the DSH module loader. */
  readonly standalone?: boolean
}

/**
 * Build the client bundle configuration.
 * @param options - package identity and paths.
 * @returns the tsdown configuration.
 */
export function clientBundle(options: ClientBundleOptions): InlineConfig {
  const stylesheets = new Map<string, Stylesheet>()
  const assets = new Map<string, string>()
  /** Source file of each virtual module; virtual ids carry package-relative keys so region comments stay portable. */
  const sources = new Map<string, string>()
  const keyOf = (file: string): string => slash(relative(options.root, file)).replace(/^(?:\.\.\/)+/u, 'workspace/')
  /** Package-relative path of a module as a chunk name: `src/client/ui/controls.tsx` becomes `client-ui-controls`. */
  const sharedChunkName = (id: string): string => keyOf(id.replace(/^\0[^:]*:/u, ''))
    .replace(/\.(?:[cm]?[jt]sx?|css)$/u, '').replace(/^src\//u, '').replace(/^node_modules\//u, '').replace(/[^A-Za-z0-9._-]+/gu, '-')
  const virtual = (prefix: string, file: string, suffix = ''): string => {
    const id = `${prefix}${keyOf(file)}${suffix}`
    sources.set(id, file)
    return id
  }

  /** Emit one asset file and return its browser reference. */
  async function emitAsset(context: { emitFile: (file: { type: 'asset'; fileName: string; source: Uint8Array }) => string }, file: string): Promise<string> {
    const extension = extname(file).toLowerCase()
    if (!ASSET_EXTENSIONS.has(extension)) throw new Error(`client bundle: ${slash(relative(options.root, file))} is not a servable asset type`)
    const bytes = await readFile(file)
    const revision = createHash('sha1').update(bytes).digest('hex').slice(0, 12)
    const name = `${basename(file, extname(file))}-${revision}${extension}`
    context.emitFile({ type: 'asset', fileName: `assets/${name}`, source: bytes })
    return `plugins/${options.id}/assets/${encodeAssetPath(name)}`
  }

  const plugin: TsdownPlugin = {
    name: 'citeciter-client-bundle',
    resolveId(source, importer) {
      if (source.startsWith('@deepseek-ai/') && !MODULE_TABLE.includes(source) && !INLINE_SAFE.test(source)) {
        throw new Error(`client bundle: "${source}" is neither in the shared module table nor an inline-safe wire layer; collaborate through Cordis services`)
      }
      if (importer === undefined || source.startsWith('\0')) return null
      if (source.endsWith(RAW_QUERY)) return this.resolve(source.slice(0, -RAW_QUERY.length), importer, { skipSelf: true }).then(resolved => resolved === null ? null : virtual(RAW_PREFIX, resolved.id, '.mjs'))
      if (source.endsWith('.css')) return this.resolve(source, importer, { skipSelf: true }).then(resolved => resolved === null ? null : virtual(CSS_PREFIX, resolved.id, CSS_SUFFIX))
      if (ASSET_EXTENSIONS.has(extname(source).toLowerCase())) return this.resolve(source, importer, { skipSelf: true }).then(resolved => resolved === null ? null : virtual(ASSET_PREFIX, resolved.id))
      return null
    },
    async load(id) {
      const file = sources.get(id)
      if (file === undefined) return null
      if (id.startsWith(RAW_PREFIX)) {
        this.addWatchFile(file)
        return `export default ${JSON.stringify(await readFile(file, 'utf8'))};`
      }
      if (id.startsWith(ASSET_PREFIX)) {
        let reference = assets.get(file)
        if (reference === undefined) {
          reference = await emitAsset(this, file)
          assets.set(file, reference)
        }
        return `export default ${ASSET_CALL}(${JSON.stringify(reference)});`
      }
      this.addWatchFile(file)
      const key = keyOf(file)
      const module = file.endsWith('.module.css')
      const result = transform({
        // Class hashes derive from the file name; a package-relative key keeps builds reproducible across checkouts.
        filename: key,
        code: await readFile(file),
        cssModules: module ? { pattern: '[hash]_[local]' } : false,
        analyzeDependencies: true,
        minify: true,
      })
      let template = templateText(result.code.toString())
      for (const dependency of result.dependencies ?? []) {
        if (dependency.type !== 'url') throw new Error(`client bundle: ${key} uses @import; inline it`)
        if (/^(?:data:|#)/u.test(dependency.url)) {
          template = template.replaceAll(templateText(dependency.placeholder), templateText(dependency.url))
          continue
        }
        const target = await this.resolve(dependency.url, file, { skipSelf: true })
        if (target === null) throw new Error(`client bundle: ${key} references missing ${dependency.url}`)
        let reference = assets.get(target.id)
        if (reference === undefined) {
          reference = await emitAsset(this, target.id)
          assets.set(target.id, reference)
        }
        template = template.replaceAll(templateText(dependency.placeholder), `\${context.asset(${JSON.stringify(reference)})}`)
      }
      stylesheets.set(id, { key, template })
      // Plain stylesheets have no JS bindings. Keep the module id so generateBundle can attach its stylesheet.
      if (!module) return { code: 'export {};', moduleSideEffects: 'no-treeshake' as const }
      const classes: Record<string, string> = {}
      // Code-point order; localeCompare depends on the build machine's locale and ICU version.
      for (const [local, value] of Object.entries(result.exports ?? {}).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)) classes[local] = value.name
      return `export default ${JSON.stringify(classes)};`
    },
    generateBundle(_output, bundle) {
      const chunks = Object.values(bundle).filter(file => file.type === 'chunk')
      if (options.standalone) {
        // Module order, as in the other bundle; the map's own order is that in which files finished loading and differs between
        // builds. The minifier drops a plain stylesheet's empty module from the chunk, so its element rules come first.
        const order = chunks.flatMap(chunk => chunk.moduleIds)
        const sheets = [...stylesheets].sort(([left], [right]) => order.indexOf(left) - order.indexOf(right) || (left < right ? -1 : 1))
        this.emitFile({ type: 'asset', fileName: 'assets/board-screen.css', source: `${sheets.map(([, sheet]) => sheet.template).join('\n')}\n` })
        return
      }
      const byName = new Map(chunks.map(chunk => [chunk.fileName, chunk]))
      /** Chunks of this bundle a chunk requires synchronously; `imports` also lists external modules. */
      const chunkImports = (fileName: string): string[] => (byName.get(fileName)?.imports ?? []).filter(name => byName.has(name))
      for (const chunk of chunks) {
        if (!chunk.isEntry && !CHUNK_FILE.test(chunk.fileName)) throw new Error(`client bundle: chunk name ${chunk.fileName} is not client.<name>.js`)
      }
      /** Static chunk closure of a chunk, dependencies first. */
      const closure = (fileName: string, seen = new Set<string>()): string[] => {
        const order: string[] = []
        for (const imported of chunkImports(fileName)) {
          if (seen.has(imported)) continue
          seen.add(imported)
          order.push(...closure(imported, seen), imported)
        }
        return order
      }
      const registrations = new Map<string, string>()
      for (const chunk of chunks) {
        const code = chunk.code
          .replace(/Promise\.resolve\(\)\.then\(\(\) => require\("\.\/(client\.[^"]+\.js)"\)\)/gu, (_call, file: string) => {
            const group = closure(file).map(name => `./${name}`)
            return `require.async(${JSON.stringify(`./${file}`)}${group.length > 0 ? `, { deps: ${JSON.stringify(group)} }` : ''})`
          })
          .replaceAll(`${ASSET_CALL}(`, 'require.asset(')
        if (/\bimport\(|Promise\.resolve\(\)\.then\(\(\) => require\(/u.test(code)) throw new Error(`client bundle: ${chunk.fileName} keeps a dynamic import the module loader cannot serve`)
        const sheets = [...chunk.moduleIds].map(id => stylesheets.get(id)).filter(sheet => sheet !== undefined)
        const meta = sheets.length === 0
          ? ''
          : `,\nmeta: () => ({ stylesheets: {\n${sheets.map(sheet => `  ${JSON.stringify(sheet.key)}: { text: (context) => \`${sheet.template}\` },`).join('\n')}\n} })`
        const deps = chunkImports(chunk.fileName).map(name => `./${name}`)
        const head = [`id: ${JSON.stringify(options.id)}`]
        if (!chunk.isEntry) head.push(`chunk: ${JSON.stringify(chunk.fileName)}`)
        if (deps.length > 0) head.push(`deps: ${JSON.stringify(deps)}`)
        registrations.set(chunk.fileName, [
          `window.__ModuleLoader__.load({ ${head.join(', ')}, factory: (require) => {`,
          'var module = { exports: {} }; var exports = module.exports;',
          code.trimEnd(),
          `return module.exports; }${meta} });`,
        ].join('\n'))
      }
      for (const chunk of chunks) {
        const own = registrations.get(chunk.fileName) ?? ''
        // The page loads only client.js, so the entry carries the chunks it requires synchronously, registered first.
        chunk.code = chunk.isEntry ? [...closure(chunk.fileName).map(name => registrations.get(name) ?? ''), own].join('\n') : own
        chunk.code = `${chunk.code.replace(/[\t ]+$/gmu, '')}\n`
      }
    },
  }

  if (options.standalone) return {
    config: false, cwd: options.root, tsconfig: options.tsconfig, outDir: options.outDir,
    entry: { 'board-screen': options.entry }, format: 'esm', platform: 'browser', target: 'es2022',
    clean: false, dts: false, sourcemap: false, minify: true, logLevel: 'warn',
    deps: { alwaysBundle: () => true }, plugins: [plugin],
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    outputOptions: { entryFileNames: 'board-screen.js', codeSplitting: false },
  }
  return {
    config: false,
    cwd: options.root,
    entry: { client: options.entry },
    tsconfig: options.tsconfig,
    outDir: options.outDir,
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    dts: false,
    sourcemap: false,
    clean: false,
    minify: false,
    logLevel: 'warn',
    // No `//#region` line per module: every page loads the entry, and 3 KB of file names help nobody there.
    inputOptions: { experimental: { attachDebugInfo: 'none' } },
    deps: {
      neverBundle: [...MODULE_TABLE],
      alwaysBundle: (specifier: string) => (MODULE_TABLE.includes(specifier) ? undefined : true),
    },
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    plugins: [plugin],
    outputOptions: {
      entryFileNames: 'client.js',
      // Shared chunks take their first module's path, because two modules with the same file name (`model.ts`) in
      // different folders would otherwise make the bundler rename one outside the `client.<name>.js` pattern.
      chunkFileNames: chunk => `client.${chunk.isDynamicEntry ? chunk.name : sharedChunkName(chunk.moduleIds[0] ?? chunk.name)}.js`,
      assetFileNames: 'assets/[name][extname]',
    },
  }
}
