/** Remove lab test Topics through the home tab of the lab conversation, in a fresh page. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { dockFloatingPanels, openLab } from './browser.ts'
import { citerRoot } from './env.ts'

/**
 * Delete Topics of the lab conversation that a scenario created.
 * @param topicIds - ids of lab-owned test Topics; never pass migrated or user Topics.
 * @returns the outcome per id.
 */
export async function deleteLabTopics(topicIds: readonly string[]): Promise<Record<string, string>> {
  const result: Record<string, string> = {}
  if (topicIds.length === 0) return result
  const lab = await openLab()
  try {
    const { page } = lab
    await page.waitForTimeout(6_000)
    await dockFloatingPanels(page)
    for (const topicId of topicIds) {
      try {
        const home = page.locator('[data-citeciter-home]').filter({ visible: true }).first()
        if (await home.count() === 0) await page.getByRole('button', { name: 'Citer', exact: true }).first().click()
        const row = page.locator(`[data-citeciter-topic-row="${topicId}"]`).filter({ visible: true }).first()
        await row.waitFor({ timeout: 10_000 })
        await row.locator('button').last().click()
        await page.getByRole('menuitem', { name: /^(删除…|Delete…)$/u }).click()
        const dialog = page.getByRole('dialog')
        await dialog.waitFor({ timeout: 5_000 })
        await dialog.getByRole('button', { name: /^(删除|Delete|永久删除|Delete permanently)$/u }).click()
        await page.waitForTimeout(2_000)
        result[topicId] = existsSync(join(citerRoot, 'catalog', `${topicId}.json`)) ? 'still present' : 'deleted'
      } catch (error: unknown) {
        result[topicId] = `failed: ${error instanceof Error ? error.message.split('\n')[0] ?? '' : String(error)}`
      }
    }
  } finally {
    await lab.close()
  }
  return result
}
