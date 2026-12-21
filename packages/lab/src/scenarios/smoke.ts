/**
 * Smoke scenario: the installed skeleton loads in the lab host. It checks that the client entry activates, the
 * home tab opens from the right-sidebar guide page, its `topics` stream delivers a baseline, Citer writes nothing
 * while only the home tab is open, and an idle page sends and receives nothing.
 * Requires a running lab host (`pnpm lab start`) with the current build installed (`pnpm lab install --build`).
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { bootGraphHas, openLab, screenshot } from '../browser.ts'
import { artifactsDir, citerRoot, hostSessions, PLUGIN } from '../env.ts'
import { diffSnapshots, snapshotFiles, type SnapshotDiff } from '../files.ts'
import { labProcesses } from '../host.ts'
import { idleWindow } from '../traffic.ts'

/** Outcome of one smoke run. */
export interface SmokeReport {
  readonly passed: boolean
  readonly failures: string[]
  readonly bootGraph: boolean
  readonly homeVisible: boolean
  readonly streamFrames: number
  readonly idle: { readonly ms: number; readonly events: number; readonly groups: Record<string, number> }
  readonly citerRoot: SnapshotDiff
  readonly hostSessions: SnapshotDiff
  readonly console: string[]
  readonly screenshot: string
  readonly report: string
}

/**
 * Run the smoke scenario.
 * @param options - idle window length in milliseconds.
 * @returns the report, also written to `.artifacts/reports`.
 */
export async function smoke(options: { idleMs: number }): Promise<SmokeReport> {
  if (labProcesses().length === 0) throw new Error('the lab host is not running; run `pnpm lab start`')
  const failures: string[] = []
  const citerBefore = await snapshotFiles([citerRoot])
  const sessionsBefore = await snapshotFiles([hostSessions])
  const lab = await openLab()
  const { page, traffic } = lab
  try {
    const bootGraph = await bootGraphHas(page, PLUGIN)
    if (!bootGraph) failures.push('the boot graph has no Citer row')

    traffic.phase('open-home')
    // The persisted layout may already show the home tab or the guide page; open only what is missing.
    await page.waitForTimeout(2_000)
    const home = page.locator('[data-citeciter-home]')
    if (!await home.isVisible()) {
      const entry = page.getByRole('button', { name: /^Citer/u }).first()
      if (!await entry.isVisible()) await page.locator('[aria-label="新标签页"], [aria-label="New tab"]').first().click({ timeout: 15_000 })
      await entry.click({ timeout: 15_000 })
    }
    let homeVisible = true
    try {
      await home.waitFor({ state: 'visible', timeout: 15_000 })
      await page.locator('[data-citeciter-home] [data-citeciter-empty], [data-citeciter-home] li').first().waitFor({ timeout: 15_000 })
    } catch (_notShown: unknown) {
      homeVisible = false
      failures.push('the home tab did not show a loaded Topic list')
    }
    await page.waitForTimeout(3_000)
    const streamFrames = traffic.events.filter(event => event.head.includes('citeciter')).length
    if (streamFrames === 0) failures.push('no Remote traffic mentions citeciter')

    const idleEvents = await idleWindow(page, traffic, options.idleMs)
    if (idleEvents.length > 0) failures.push(`${String(idleEvents.length)} network events during the idle window`)
    const shot = await screenshot(page, 'smoke-home')

    const activation = lab.console.filter(line => /did not activate|citeciter.*(error|failed)/iu.test(line))
    if (activation.length > 0) failures.push(`console reports a Citer failure: ${activation.join(' / ')}`)
    const citerDiff = diffSnapshots(citerBefore, await snapshotFiles([citerRoot]))
    if (citerDiff.added.length + citerDiff.removed.length + citerDiff.changed.length > 0) failures.push('Citer wrote files although no Topic ran')

    const directory = join(artifactsDir, 'reports')
    await mkdir(directory, { recursive: true })
    const report = join(directory, `smoke-${new Date().toISOString().replace(/[:.]/gu, '-')}.json`)
    const result: SmokeReport = {
      passed: failures.length === 0,
      failures,
      bootGraph,
      homeVisible,
      streamFrames,
      idle: { ms: options.idleMs, events: idleEvents.length, groups: traffic.summary(idleEvents[0]?.phase ?? '') },
      citerRoot: citerDiff,
      hostSessions: diffSnapshots(sessionsBefore, await snapshotFiles([hostSessions])),
      console: lab.console,
      screenshot: shot,
      report,
    }
    await writeFile(report, `${JSON.stringify({ ...result, traffic: { sockets: traffic.sockets, openHome: traffic.summary('open-home') } }, null, 2)}\n`)
    return result
  } finally {
    await lab.close()
  }
}
