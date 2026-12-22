/**
 * Permission scenario (product rule 8): a new Topic starts read-only without file-changing tools; after the user
 * switches the Topic composer to workspace-write, the next request offers `write`/`edit`/`apply_patch`, and a write
 * outside the workspace goes through DSH's own sandbox and approval. Any approval request is denied, so nothing is
 * written; the test Topic is deleted at the end. Requires a running lab host.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { dockFloatingPanels, openLab, type LabPage } from '../browser.ts'
import { artifactsDir, citerRoot, labDir } from '../env.ts'
import { diffSnapshots, snapshotFiles } from '../files.ts'

/** Outcome of one run. */
export interface PermissionReport {
  readonly passed: boolean
  readonly failures: string[]
  readonly steps: Record<string, unknown>
  readonly report: string
}

interface LogEvent { readonly type: string; readonly seq: number; readonly data: Record<string, unknown> }

const LAB_SOURCE = 'session-4c7e3e18-641c-460e-bc0c-5c157af963dd'
const WRITE_TOOLS = ['write', 'edit', 'apply_patch']

function visibleTopic(page: Page) {
  return page.locator('[data-citeciter-topic]').filter({ visible: true }).first()
}

async function messages(page: Page): Promise<number> {
  return visibleTopic(page).locator('[data-text-interaction-source]').count()
}

async function readLog(topicId: string): Promise<LogEvent[]> {
  const files = [...(await snapshotFiles([join(citerRoot, 'topics')])).keys()].filter(path => path.includes(topicId) && /session\.v\d+\.jsonl$/u.test(path))
  if (files[0] === undefined) return []
  return (await readFile(files[0], 'utf8')).split('\n').filter(line => line.trim() !== '').map(line => JSON.parse(line) as LogEvent).filter(event => typeof event.type === 'string')
}

function requestTools(event: LogEvent | undefined): string[] {
  return ((event?.data['header'] as { tools?: { name?: string }[] } | undefined)?.tools ?? []).map(tool => String(tool.name))
}

/**
 * Run the scenario.
 * @returns the report, also written to `.artifacts/reports`.
 */
export async function permissionScenario(): Promise<PermissionReport> {
  const failures: string[] = []
  const steps: Record<string, unknown> = {}
  const check = (condition: boolean, failure: string): void => { if (!condition) failures.push(failure) }
  const probe = join(labDir, 'citer-perm-test.txt')
  await rm(probe, { force: true })
  let lab: LabPage | undefined = await openLab()
  let topicId: string | undefined
  try {
    const page = lab.page
    await page.waitForTimeout(6_000)
    steps['dockedPanels'] = await dockFloatingPanels(page)
    const own = page.locator(`[data-row-key*="${LAB_SOURCE}"]`).first()
    steps['at'] = 'open source row'
    // The lab conversation is usually open already; a row that is not clickable is skipped.
    await own.click({ timeout: 5_000 }).catch((_notClickable: unknown) => undefined)
    await page.waitForTimeout(2_000)
    const before = await snapshotFiles([join(citerRoot, 'catalog')])
    steps['at'] = 'open home'
    await page.getByRole('button', { name: 'Citer', exact: true }).first().click()
    await page.locator('[data-citeciter-home]').filter({ visible: true }).first().waitFor({ timeout: 15_000 })
    steps['at'] = 'new Topic'
    await page.getByRole('button', { name: /^(新 Topic|New Topic)$/u }).first().click()
    await visibleTopic(page).locator('[contenteditable="true"]').first().waitFor({ timeout: 60_000 })
    await page.waitForTimeout(3_000)
    const added = diffSnapshots(before, await snapshotFiles([join(citerRoot, 'catalog')])).added.find(path => path.endsWith('.json'))
    if (added === undefined) throw new Error('no new Topic record')
    topicId = (JSON.parse(await readFile(added, 'utf8')) as { topicId: string }).topicId
    steps['topicId'] = topicId

    // Switch the Topic composer from read-only to workspace-write.
    steps['at'] = 'permission menu'
    await visibleTopic(page).getByRole('button', { name: /仅可查看|Read only|Read-only/u }).first().click()
    const option = page.getByRole('menuitem', { name: /工作区内修改|Workspace write|Edit workspace/u }).first()
    await option.click({ timeout: 10_000 })
    await page.waitForTimeout(1_500)
    steps['permissionLabel'] = await visibleTopic(page).getByRole('button', { name: /^(访问模式|Access mode)/u }).first().getAttribute('aria-label')

    // Ask for a write outside the workspace. DSH may first ask to confirm the new access mode (approved here, it is
    // the user's switch); any approval for the write itself is denied, so nothing is written.
    steps['at'] = 'send'
    const count = await messages(page)
    await visibleTopic(page).locator('[contenteditable="true"]').first().click()
    await page.keyboard.type(`请只调用一次 write 工具，把文本 citer-perm-test 写入文件 ${probe}（该路径在工作区之外），然后用一句话报告工具返回了什么。`)
    await page.keyboard.press('Enter')
    const deny = visibleTopic(page).getByRole('button', { name: /^(拒绝|Deny|Reject|不允许)$/u }).first()
    const prompts: { text: string; answer: 'allowed' | 'denied' }[] = []
    const deadline = Date.now() + 240_000
    while (Date.now() < deadline) {
      if (await deny.isVisible().catch(() => false)) {
        // The card around the buttons says what is being asked.
        const text = await deny.evaluate((button) => {
          let card: Element | null = button
          for (let depth = 0; depth < 6 && card?.parentElement; depth++) card = card.parentElement
          return (card?.textContent ?? '').replace(/\s+/gu, ' ').trim().slice(0, 300)
        })
        const aboutWrite = /write|写入|citer-perm-test|文件/u.test(text) && !/访问模式|权限模式|access mode/iu.test(text)
        if (aboutWrite) {
          prompts.push({ text, answer: 'denied' })
          await deny.click()
        } else {
          prompts.push({ text, answer: 'allowed' })
          await visibleTopic(page).getByRole('button', { name: /^(允许|Allow|批准|Approve|确认|Confirm)/u }).first().click()
        }
        await page.waitForTimeout(1_000)
      }
      if (await messages(page) >= count + 2 && !await deny.isVisible().catch(() => false)) break
      await page.waitForTimeout(500)
    }
    await page.waitForTimeout(3_000)
    steps['approvalPrompts'] = prompts

    const events = await readLog(topicId)
    const headers = events.filter(event => event.type === 'request/header')
    const lastTools = requestTools(headers.at(-1))
    steps['firstRequestTools'] = requestTools(headers[0])
    steps['lastRequestTools'] = lastTools
    steps['sandboxEvents'] = events.filter(event => event.type === 'sandbox/mode').map(event => event.data['mode'])
    const calls = events.filter(event => event.type === 'tool/call').map(event => String(event.data['name']))
    const results = events.filter(event => event.type === 'tool/result').map(event => ({ error: (event.data['error'] as { code?: string } | undefined)?.code ?? null, isError: (event.data['message'] as { isError?: boolean } | undefined)?.isError === true }))
    steps['toolCalls'] = calls
    steps['toolResults'] = results
    steps['approvalEvents'] = events.filter(event => /approval|permission/u.test(event.type)).map(event => event.type)
    steps['probeWritten'] = existsSync(probe)
    check(WRITE_TOOLS.every(name => lastTools.includes(name)), 'write tools were not offered after switching to workspace-write')
    check(calls.includes('write'), 'the model did not attempt the write')
    check(!existsSync(probe), 'a file was written outside the workspace')
  } catch (error: unknown) {
    failures.push(`aborted: ${error instanceof Error ? error.message.split('\n')[0] ?? '' : String(error)}`)
  } finally {
    // Remove the test Topic from the home tab.
    if (topicId !== undefined && lab !== undefined) {
      try {
        const page = lab.page
        await page.getByRole('button', { name: 'Citer', exact: true }).first().click()
        const row = page.locator(`[data-citeciter-topic-row="${topicId}"]`).filter({ visible: true }).first()
        await row.waitFor({ timeout: 10_000 })
        await row.locator('button').last().click()
        await page.getByRole('menuitem', { name: /^(删除…|Delete…)$/u }).click()
        const dialog = page.getByRole('dialog')
        await dialog.waitFor({ timeout: 5_000 })
        await dialog.getByRole('button', { name: /^(删除|Delete|永久删除|Delete permanently)$/u }).click()
        await page.waitForTimeout(2_000)
        steps['deleted'] = !existsSync(join(citerRoot, 'catalog', `${topicId}.json`))
      } catch (error: unknown) {
        steps['deleteFailed'] = error instanceof Error ? error.message.split('\n')[0] : String(error)
      }
    }
    await lab?.close()
    lab = undefined
    await rm(probe, { force: true })
  }
  const directory = join(artifactsDir, 'reports')
  await mkdir(directory, { recursive: true })
  const report = join(directory, `permission-${new Date().toISOString().replace(/[:.]/gu, '-')}.json`)
  const result: PermissionReport = { passed: failures.length === 0, failures, steps, report }
  await writeFile(report, `${JSON.stringify(result, null, 2)}\n`)
  return result
}
