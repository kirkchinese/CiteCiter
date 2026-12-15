import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

/** Run on a Playwright Chromium page with a single idle, cited Topic open in the DSH sidebar. */
export async function checkTabLayout(page) {
  const tab = page.locator('[data-citeciter-panel][data-arrangement="tab"]:visible')
  await tab.locator('[data-citeciter-message] ol > li').first().waitFor({ state: 'attached' })
  const bars = tab.locator('details[class*="contextBar"], [class*="usageBar"]')
  assert.equal(await bars.count(), 2, 'Use a Topic with a citation and token usage')
  const previous = await tab.evaluate(element => element.style.height)
  try {
    for (const height of [440, 441]) {
      await tab.evaluate((element, px) => { element.style.height = `${px}px` }, height)
      for (const bar of [bars.first(), bars.last()]) await bar.waitFor({ state: height === 440 ? 'hidden' : 'visible' })
      assert.ok(await tab.locator('textarea').first().isVisible())
    }
  } finally {
    await tab.evaluate((element, height) => { element.style.height = height }, previous)
  }

  const session = await page.context().newCDPSession(page)
  const metrics = async () => Object.fromEntries(
    (await session.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]),
  )
  try {
    await session.send('Performance.enable')
    await delay(500)
    // The loop occurs in native layout, so React render counts and DOM changes miss it.
    const start = await metrics()
    await delay(2000)
    const end = await metrics()
    const layouts = end.LayoutCount - start.LayoutCount
    const busy = (end.TaskDuration - start.TaskDuration) / (end.Timestamp - start.Timestamp)
    assert.ok(layouts < 20 && busy < 0.5, `Idle tab: ${layouts} layouts; main thread ${(busy * 100).toFixed(1)}% busy`)
    return { layouts, busy }
  } finally {
    await session.detach()
  }
}
