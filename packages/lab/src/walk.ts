/**
 * `pnpm lab walk`: a throw-away DSH home, the steps a person takes, and a report with a picture per step.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type BrowserContext } from 'playwright-core'
import { createHome, deleteHome, keepHome, pageUrl, startHost, stopHost, sweep, type WalkHome } from './home.ts'
import { startProxy, type PageProxy } from './proxy.ts'
import { writeReport, type Row } from './report.ts'
import { quote, run } from './run.ts'
import { STEPS, type Step, type Walk } from './steps.ts'
import { TrafficRecorder } from './traffic.ts'
import { Seen, User } from './ui.ts'

/** Options of one walk. */
export interface WalkOptions {
  readonly root: string
  readonly cli: string
  readonly only: readonly string[]
  readonly keep: boolean
  readonly dark: boolean
  /** A packed plugin to install instead of building the repository. */
  readonly plugin: string | undefined
}

const repo = fileURLToPath(new URL('../../../', import.meta.url))
const ORDER = ['first', 'ask', 'paper', 'marks', 'code', 'compare', 'board', 'quote', 'own-quote', 'sendback', 'files', 'branch', 'click', 'change', 'long', 'model', 'drop', 'restart', 'tidy', 'whole', 'idle']
const STEP_MS = 120_000
/** How much later the host hears the page during the first visit, so that DSH still makes its first session when Citer is opened. */
const SLOW_MS = 700
/** What a fact is, in the words of the report. */
const FACTS: Record<string, string> = { alone: '在首页提问', doc: '打开文档', code: '让对话改文件', side: '在对话旁问 Citer', codeDoc: '代码对照' }

/** Steps to run: the chosen ones and, before them, the ones that make what they build on. */
function chosen(only: readonly string[]): Step[] {
  const byId = new Map(STEPS.map(step => [step.id, step]))
  if (only.length === 0) return ORDER.flatMap(id => byId.get(id) ?? [])
  const unknown = only.filter(id => !byId.has(id))
  if (unknown.length) throw new Error(`unknown steps ${unknown.join(', ')}; steps: ${ORDER.join(', ')}`)
  const wanted = new Set<string>()
  const add = (id: string): void => {
    if (wanted.has(id)) return
    wanted.add(id)
    for (const fact of byId.get(id)?.needs ?? []) {
      const maker = STEPS.find(step => step.gives.includes(fact))
      if (maker) add(maker.id)
    }
  }
  for (const id of only) add(id)
  return ORDER.filter(id => wanted.has(id)).flatMap(id => byId.get(id) ?? [])
}

/** Build and pack the plugin from the repository. */
function pack(destination: string): string {
  mkdirSync(destination, { recursive: true })
  const plugin = join(repo, 'packages', 'citeciter')
  const built = run('pnpm run build', { cwd: plugin })
  if (built.status !== 0) throw new Error(`build failed:\n${built.output.slice(-3000)}`)
  const packed = run(`pnpm pack --pack-destination ${quote(destination)}`, { cwd: plugin })
  if (packed.status !== 0) throw new Error(`pnpm pack failed:\n${packed.output.slice(-2000)}`)
  const file = readdirSync(destination).find(name => name.endsWith('.tgz'))
  if (!file) throw new Error(`no tarball in ${destination}`)
  return join(destination, file)
}

const hideToken = (text: string): string => text.replace(/token=[^&\s"']+/gu, 'token=…')

/** Warnings and errors the host printed, once each. */
function hostWarnings(home: WalkHome): string[] {
  if (!existsSync(home.log)) return []
  const lines = readFileSync(home.log, 'utf8').split(/\r?\n/u).filter(line => /\b(warn|warning|error|fail(ed)?)\b/iu.test(line))
  return [...new Set(lines.map(line => hideToken(line).slice(0, 300)))].slice(0, 60)
}

/** Run the steps in order; a step whose facts are missing is skipped with the reason. */
async function runSteps(w: Walk, steps: readonly Step[], out: string, rows: Row[], at: { step: string }): Promise<void> {
  for (const [index, step] of steps.entries()) {
    at.step = step.id
    const picture = `${String(index + 1).padStart(2, '0')}-${step.id}.png`
    const missing = step.needs.filter(fact => !w.facts.has(fact))
    if (missing.length) {
      rows.push({ step, result: 'skip', seen: `没走：前面${missing.map(fact => FACTS[fact] ?? fact).join('、')}没成`, seconds: 0 })
      continue
    }
    const t0 = Date.now()
    let result: Row['result'] = 'pass', seen: string, detail: string | undefined
    try {
      await w.user.closeNotices()
      let timer: NodeJS.Timeout | undefined
      seen = await Promise.race([step.run(w), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Seen(`这一步超过 ${String(STEP_MS / 1000)} 秒`)), STEP_MS) })])
        .finally(() => {
          clearTimeout(timer)
          // Only the first step runs with late calls, also when it failed before it could end them.
          w.proxy.slow(0)
        })
    } catch (error: unknown) {
      result = 'fail'
      const clean = (text: string): string => hideToken(text).replace(/\x1b\[[0-9;]*m/gu, '').split('\n').filter(line => line.trim() && !/^Call log/u.test(line)).slice(0, 2).map(line => line.trim()).join(' ')
      if (error instanceof Seen) {
        seen = error.message
        detail = error.detail === undefined ? undefined : clean(error.detail)
      } else {
        seen = '页面上找不到该点的地方，或者它没有反应'
        detail = clean(error instanceof Error ? error.message : String(error))
      }
    }
    if (w.user.notes.length) seen = `${seen}（${w.user.notes.splice(0).join('；')}）`
    const seconds = (Date.now() - t0) / 1000
    await w.page.screenshot({ path: join(out, picture) }).catch((_closed: unknown) => undefined)
    rows.push({ step, result, seen, seconds, picture, ...detail === undefined ? {} : { detail } })
    console.log(`${result === 'pass' ? '✓' : '✗'} ${step.id} (${seconds.toFixed(1)} s): ${seen}${detail ? ` [${detail}]` : ''}`)
    // A selection bar, menu or floating board a step left open must not take the next step's click.
    await w.page.keyboard.press('Escape').catch((_closed: unknown) => undefined)
    await w.user.closeFloating().catch((_gone: unknown) => undefined)
  }
}

/**
 * Walk once and write the report. Whatever fails once the home exists, the host is stopped and the home deleted
 * (unless `keep`), also on Ctrl+C; homes of walks that died otherwise are swept at the start of the next walk.
 * @param options - the walk's options.
 * @returns 1 when a step failed, else 0.
 */
export async function walk(options: WalkOptions): Promise<number> {
  const steps = chosen(options.only)
  const stamp = new Date().toISOString().replace(/[:.]/gu, '-')
  const out = join(repo, 'packages', 'lab', '.artifacts', 'walk', stamp)
  mkdirSync(out, { recursive: true })
  const started = Date.now()
  const plugin = options.plugin ? resolve(options.plugin) : pack(join(out, 'pack'))
  const version = /\d+\.\d+\.\d+\S*/u.exec(run(`${quote(options.cli)} --version`).output)?.[0] ?? '?'
  for (const dir of await sweep(options.root)) console.log(`stopped the host of a walk that died and deleted ${dir}`)
  const home = createHome({ root: options.root, cli: options.cli, plugin })
  console.log(`walk home ${home.dir}, port ${String(home.port)}, DSH ${version}`)
  const rows: Row[] = []
  const consoleLines: string[] = []
  const idle: string[] = []
  const facts = new Map<string, string>()
  const at = { step: 'start' }
  let proxy: PageProxy | undefined
  let context: BrowserContext | undefined
  let finished = false
  const finish = async (): Promise<void> => {
    if (finished) return
    finished = true
    await context?.close().catch((_closed: unknown) => undefined)
    await proxy?.close()
    if (options.keep) {
      keepHome(home)
      console.log(`kept ${home.dir}; page ${hideToken(pageUrl(home) ?? '')} (the token is in ${home.log}); the host's process id is in ${join(home.dir, 'walk.json')}, stop it with taskkill /PID <host> /T /F`)
      return
    }
    await stopHost(home)
    await deleteHome(home)
  }
  const interrupted = (): void => { void finish().finally(() => process.exit(130)) }
  process.once('SIGINT', interrupted)
  try {
    let url = await startHost(home)
    proxy = await startProxy(home.proxyPort, home.port)
    const proxied = (address: string): string => address.replace(`:${String(home.port)}`, `:${String(home.proxyPort)}`)
    context = await chromium.launchPersistentContext(join(home.dir, 'browser'), {
      channel: 'msedge', headless: true, viewport: { width: 1440, height: 900 }, locale: 'zh-CN', colorScheme: options.dark ? 'dark' : 'light',
    })
    const page = context.pages()[0] ?? await context.newPage()
    page.setDefaultTimeout(10_000)
    page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') consoleLines.push(`[${at.step}] ${message.type()}: ${hideToken(message.text()).slice(0, 400)}`) })
    page.on('pageerror', (error) => { consoleLines.push(`[${at.step}] pageerror: ${hideToken(String(error)).slice(0, 400)}`) })
    const traffic = await TrafficRecorder.attach(context, page)
    const user = new User(page)
    if (steps[0]?.id === 'first') proxy.slow(SLOW_MS)
    await page.goto(proxied(url), { waitUntil: 'domcontentloaded' })
    await user.ready()
    const w: Walk = {
      page, user, home, proxy, traffic, facts, idle, pdf: fileURLToPath(new URL('../fixtures/plos-social.pdf', import.meta.url)),
      async restart() {
        // A restart gives the host a new token, so the person opens the new address; the old page must not reload
        // itself into the new host at the same time, which would run its bundles twice.
        await page.goto('about:blank')
        await stopHost(home)
        url = await startHost(home)
        await page.goto(proxied(url), { waitUntil: 'domcontentloaded' })
        await user.ready()
      },
    }
    await runSteps(w, steps, out, rows, at)
  } finally {
    const text = writeReport(out, { rows, console: consoleLines, warnings: hostWarnings(home), idle, dsh: version, seconds: (Date.now() - started) / 1000 })
    console.log(text)
    console.log(`report ${join(out, 'index.html')}`)
    writeFileSync(join(out, 'facts.json'), `${JSON.stringify(Object.fromEntries(facts), null, 2)}\n`)
    process.off('SIGINT', interrupted)
    await finish()
  }
  return rows.some(row => row.result === 'fail') ? 1 : 0
}
