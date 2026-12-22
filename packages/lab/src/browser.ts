/** Headless Edge on the lab page, with a persistent profile so sidebar layouts survive reloads. */
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, type BrowserContext, type Page } from 'playwright-core'
import { artifactsDir, browserProfile } from './env.ts'
import { labUrl } from './host.ts'
import { TrafficRecorder } from './traffic.ts'

/** An open lab page. */
export interface LabPage {
  readonly context: BrowserContext
  readonly page: Page
  /** Records every request and WebSocket frame from before the first navigation. */
  readonly traffic: TrafficRecorder
  /** Console errors, page errors and lines mentioning Citer. */
  readonly console: string[]
  close(): Promise<void>
}

/**
 * Open the lab page.
 * @param options - viewport and device scale (2 for documentation screenshots).
 * @returns the page with traffic recording attached before navigation.
 */
export async function openLab(options: { width?: number; height?: number; scale?: number } = {}): Promise<LabPage> {
  const url = await labUrl()
  if (url === undefined) throw new Error('the lab host is not running; run `pnpm lab start`')
  const context = await chromium.launchPersistentContext(browserProfile, {
    channel: 'msedge',
    headless: true,
    viewport: { width: options.width ?? 1600, height: options.height ?? 1000 },
    deviceScaleFactor: options.scale ?? 1,
  })
  const page = context.pages()[0] ?? await context.newPage()
  const traffic = await TrafficRecorder.attach(context, page)
  const lines: string[] = []
  page.on('console', (message) => {
    const text = message.text()
    if (message.type() === 'error' || /citeciter|citer/iu.test(text)) lines.push(`${message.type()}: ${text}`)
  })
  page.on('pageerror', (error) => { lines.push(`pageerror: ${String(error)}`) })
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 })
  await page.waitForLoadState('load')
  await dismissPreviewNotice(page)
  return { context, page, traffic, console: lines, close: () => context.close() }
}

/**
 * Dismiss the DSH preview notice when it shows.
 * @param page - lab page.
 */
export async function dismissPreviewNotice(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: /^(继续|Continue)$/u })
  try {
    await button.first().click({ timeout: 5_000 })
  } catch (_noNotice: unknown) {
    // The notice shows only on a profile's first visits.
  }
}

/**
 * Dock every floating panel back into the sidebar, so a board left floating by an earlier run does not cover the
 * page. Nothing is closed.
 * @param page - lab page.
 * @returns how many panels were docked.
 */
export async function dockFloatingPanels(page: Page): Promise<number> {
  let docked = 0
  for (let attempt = 0; attempt < 5; attempt++) {
    const dock = page.locator('section[data-dockkit-float]').getByRole('button', { name: /^(收回到侧边栏|Dock to sidebar|Return to sidebar)$/u }).first()
    if (await dock.count() === 0) break
    await dock.click({ timeout: 5_000 })
    await page.waitForTimeout(500)
    docked++
  }
  return docked
}

/**
 * Save a screenshot under `.artifacts/shots`.
 * @param page - lab page.
 * @param name - file name without extension.
 * @returns the file path.
 */
export async function screenshot(page: Page, name: string): Promise<string> {
  const directory = join(artifactsDir, 'shots')
  await mkdir(directory, { recursive: true })
  const path = join(directory, `${name}.png`)
  await page.screenshot({ path })
  return path
}

/**
 * Whether the page's boot graph contains a client package.
 * @param page - lab page.
 * @param name - package name.
 * @returns true when a boot graph row names the package.
 */
export async function bootGraphHas(page: Page, name: string): Promise<boolean> {
  return page.evaluate(packageName => JSON.stringify((window as unknown as { __DSH_BOOT__?: unknown }).__DSH_BOOT__ ?? null).includes(packageName), name)
}
