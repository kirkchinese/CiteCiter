import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

/** Run on a newly opened, settled test Topic with over 120 visible text messages. */
export async function checkEarlierMessages(page) {
  const tab = page.locator('[data-citeciter-panel][data-arrangement="tab"]:visible')
  const more = tab.getByRole('button', { name: /^(加载更早消息|Load earlier messages)$/ })
  const rows = tab.locator('[aria-live="polite"] > [data-citeciter-message]')
  await more.waitFor()
  assert.equal(await rows.count(), 60)
  await more.scrollIntoViewIfNeeded()
  const first = await rows.first().elementHandle()
  try {
    const top = await first.evaluate(el => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      return el.getBoundingClientRect().top
    })
    await more.click()
    await rows.nth(119).waitFor({ state: 'attached' })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const result = await first.evaluate(el => ({
      top: el.getBoundingClientRect().top,
      selected: el.isConnected && window.getSelection()?.containsNode(el, true),
    }))
    assert.ok(result.selected, 'Prepending history lost the original selection')
    assert.ok(Math.abs(result.top - top) < 3, 'Prepending history moved the reading anchor')
    return { rows: await rows.count(), shift: result.top - top }
  } finally {
    await first.dispose()
  }
}

/** Sample a settled DSH Web Topic. Count decoded HTTP bodies without recording any conversation data. */
export async function checkIdleRefresh(page) {
  const pending = []
  const observe = response => {
    const data = response.request().postData() ?? ''
    if (!response.url().includes('citeciter') && !data.includes('citeciter')) return
    const action = /"action":"(get|list|native-state|board-capture-pending)"/.exec(data)?.[1]
    if (action === undefined) return
    pending.push(response.body().then(body => ({ action, bytes: body.length, update: body.includes('topic-update') }), () => ({ action, failed: true })))
  }
  page.on('response', observe)
  try {
    await delay(5250)
  } finally {
    page.off('response', observe)
  }
  const rows = await Promise.all(pending)
  assert.ok(!rows.some(row => row.failed), 'Failed to read a Citer response')
  const reads = rows.filter(row => row.action === 'get')
  assert.ok(reads.length > 0 && reads.every(row => row.update), 'Idle reads must not replay history')
  assert.ok(!rows.some(row => row.action === 'native-state'), 'An idle queue must not poll separately')
  assert.ok(rows.filter(row => row.action === 'board-capture-pending').length <= 1, 'Idle captures must wait for work')
  return { responses: rows.length, bytes: rows.reduce((n, row) => n + row.bytes, 0), updates: reads.length }
}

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
