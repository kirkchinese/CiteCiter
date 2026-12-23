/**
 * Build `lib/` deterministically:
 * 0. workspace packages rebuild the artifacts the bundles inline (their `dist/` is not committed);
 * 1. `tsc -p tsconfig.host-build.json` compiles the Host (standard decorators) into `.build/host`;
 * 2. tsdown bundles the Host entries into `lib/index.js` and `lib/typert.js`, inlining workspace packages and keeping
 *    DSH packages, zod and Node built-ins external;
 * 3. tsdown bundles the browser face from source with the client preset (`client-bundle.ts`);
 * 4. checks: Host imports resolve to declared peers, client requests stay in the module table, the initial client
 *    script stays within its budget.
 * Run with `node scripts/build.ts`.
 */
import { execFileSync, execSync } from 'node:child_process'
import { readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { builtinModules, createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, type InlineConfig } from 'tsdown'
import ts from 'typescript'
import { clientBundle, MODULE_TABLE } from './client-bundle.ts'
import { buildReader, readerClient } from './reader-build.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const lib = join(root, 'lib')
const intermediate = join(root, '.build')
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as {
  name: string
  peerDependencies?: Record<string, string>
  dependencies?: Record<string, string>
}

/** Budget of the script every page loads; lazy chunks are excluded. */
const INITIAL_CLIENT_BUDGET = 192 * 1024

/** Package scripts producing workspace artifacts the bundles import, such as the lecture worker source (`?raw`). */
const PREBUILDS: readonly { readonly packageDir: string; readonly script: string }[] = [
  { packageDir: join(root, '..', 'lecture-engine'), script: 'build:worker' },
]

/**
 * pnpm truncates and hashes long virtual-store directory names at a platform-dependent length,
 * so region comments name dependencies by package path only.
 */
const STORE_REGION_PATH = /^([\t ]*\/\/#region )(?:\.\.\/)*node_modules\/\.pnpm\/[^/\n]+\/node_modules\//gmu

async function clean(): Promise<void> {
  await Promise.all([rm(lib, { recursive: true, force: true }), rm(intermediate, { recursive: true, force: true })])
}

function prebuild(): void {
  for (const step of PREBUILDS) execSync(`pnpm run ${step.script}`, { cwd: step.packageDir, stdio: 'inherit' })
}

function compileHost(): void {
  const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc')
  execFileSync(process.execPath, [tsc, '-p', 'tsconfig.host-build.json'], { cwd: root, stdio: 'inherit' })
}

/** Runtime packages the Host bundle leaves to the DSH installation or to npm. */
function hostExternal(specifier: string): boolean {
  if (specifier.startsWith('node:') || builtinModules.includes(specifier)) return true
  if (specifier.startsWith('@deepseek-ai/') || specifier === 'zod' || specifier.startsWith('zod/')) return true
  return Object.keys(manifest.dependencies ?? {}).some(name => specifier === name || specifier.startsWith(`${name}/`))
}

/** The TeX font the board's MathJax provider uses (a dependency of the lecture engine). */
const texFont = join(root, '..', 'lecture-engine', 'node_modules', '@mathjax', 'mathjax-tex-font', 'mjs')

/**
 * MathJax imports its default font through the `#default-font/*` subpath; map it to the TeX font the provider loads,
 * so the Host bundle ships one math font (as the engine's worker build does).
 */
const mathjaxFont = {
  name: 'citeciter-mathjax-font',
  resolveId(source: string): string | null {
    return source.startsWith('#default-font/') ? join(texFont, source.slice('#default-font/'.length)) : null
  },
}

function hostBundle(): InlineConfig {
  return {
    config: false,
    cwd: root,
    plugins: [mathjaxFont],
    entry: {
      index: join(intermediate, 'host', 'host', 'index.js'), typert: join(intermediate, 'host', 'host', 'typert.js'),
      'host-highlight': join(intermediate, 'host', 'host', 'code', 'highlight-worker.js'),
    },
    tsconfig: false,
    outDir: 'lib',
    format: 'esm',
    platform: 'node',
    target: 'node22',
    fixedExtension: false,
    dts: false,
    sourcemap: false,
    clean: false,
    minify: false,
    logLevel: 'warn',
    deps: {
      neverBundle: hostExternal,
      alwaysBundle: (specifier: string) => (hostExternal(specifier) ? undefined : true),
    },
    outputOptions: { entryFileNames: '[name].js', chunkFileNames: 'host-[name].js' },
  }
}

/** Normalize emitted text so the committed lib/ is identical on every platform. */
async function normalize(): Promise<void> {
  for (const name of await readdir(lib)) {
    if (!name.endsWith('.js')) continue
    const file = join(lib, name)
    const text = await readFile(file, 'utf8')
    const next = `${text.replace(/[\t ]+$/gmu, '').replace(STORE_REGION_PATH, '$1node_modules/').trimEnd()}\n`
    if (next !== text) await writeFile(file, next)
  }
}

/**
 * Every bare module request in emitted JavaScript. It reads the syntax tree: a text search takes prose and inlined
 * worker source for imports, and `ts.preProcessFile` misses real ones in a bundle.
 */
function requests(code: string): string[] {
  const found = new Set<string>()
  const pending: ts.Node[] = [ts.createSourceFile('emitted.js', code, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS)]
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    let request: ts.Node | undefined
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) request = node.moduleSpecifier
    else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
      || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) request = node.arguments[0]
    if (request !== undefined && ts.isStringLiteralLike(request) && !request.text.startsWith('.')) found.add(request.text)
    ts.forEachChild(node, (child) => { pending.push(child) })
  }
  return [...found]
}

async function check(): Promise<void> {
  const problems: string[] = []
  const peers = Object.keys(manifest.peerDependencies ?? {})
  const runtime = [...peers, ...Object.keys(manifest.dependencies ?? {})]
  const files = (await readdir(lib)).filter(name => name.endsWith('.js'))
  for (const name of files) {
    const code = await readFile(join(lib, name), 'utf8')
    for (const request of requests(code)) {
      if (name.startsWith('client')) {
        if (!MODULE_TABLE.includes(request)) problems.push(`${name} requires "${request}", which is not in the shared module table`)
      } else if (!request.startsWith('node:') && !builtinModules.includes(request) && !runtime.some(dep => request === dep || request.startsWith(`${dep}/`))) {
        problems.push(`${name} imports "${request}", which package.json does not declare as a peer or dependency`)
      }
    }
  }
  const initial = (await stat(join(lib, 'client.js'))).size
  if (initial > INITIAL_CLIENT_BUDGET) problems.push(`lib/client.js is ${String(initial)} bytes, over the ${String(INITIAL_CLIENT_BUDGET)} byte budget`)
  if (problems.length > 0) throw new Error(`build checks failed:\n- ${problems.join('\n- ')}`)
  const sizes = await Promise.all(files.map(async name => `${name} ${(await stat(join(lib, name))).size}`))
  console.log(`lib/: ${sizes.join(', ')}`)
}

await clean()
prebuild()
compileHost()
await build(hostBundle())
await buildReader(root, lib)
await build(readerClient(clientBundle({ id: manifest.name, root, entry: 'src/client/index.tsx', outDir: 'lib', tsconfig: 'tsconfig.client.json' })))
await build(clientBundle({ id: manifest.name, root, entry: 'src/client/board/screen.tsx', outDir: 'lib', tsconfig: 'tsconfig.client.json', standalone: true }))
await rm(intermediate, { recursive: true, force: true })
await normalize()
await check()
