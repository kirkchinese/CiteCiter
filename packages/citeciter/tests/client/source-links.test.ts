/// <reference types="node" />
import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { sourceLinks } from '../../src/client/entry/source-links.ts'

/** DSH's right column for one on-screen source: `setFullscreen` as its store does it, narrow windows always fullscreen. */
function column(start: { expanded: boolean; mode: 'push' | 'fullscreen'; narrow: boolean }) {
  const state = { ...start }
  const notices: string[] = []
  const ctx = {
    sessions: { binding: () => ({ session: { loadThrough: async () => {} } }) },
    contextMenus: { notify: (text: string) => { notices.push(text) } },
    uiConversation: { binding: () => ({ target: () => ({ getSnapshot: () => undefined }) }) },
    sidebarRight: {
      mounted: { getSnapshot: () => 'source' },
      isFullscreen: () => state.expanded && (state.narrow || state.mode === 'fullscreen'),
      exitFullscreen() {
        if (!state.expanded || (!state.narrow && state.mode !== 'fullscreen')) return
        state.mode = 'push'
        if (state.narrow) state.expanded = false
      },
      toggleExpanded() { state.expanded = !state.expanded },
    },
  } as unknown as Context
  const links = sourceLinks(ctx, (key => key) as TranslateNS<'citeciter'>)
  const revealed: boolean[] = []
  links.register('source', 'm1', reason => { revealed.push(reason) })
  const jump = () => links.jump('source' as SessionId, { messageId: 'm1' }, true)
  return { state, notices, revealed, jump }
}

const raf = globalThis.requestAnimationFrame
beforeEach(() => { globalThis.requestAnimationFrame = (run: FrameRequestCallback) => { run(0); return 0 } })
afterEach(() => { globalThis.requestAnimationFrame = raf })

test('a jump from a fullscreen column leaves it open beside the chat, not collapsed into fullscreen', async () => {
  const c = column({ expanded: true, mode: 'fullscreen', narrow: false })
  await c.jump()
  assert.deepEqual(c.state, { expanded: true, mode: 'push', narrow: false })
  assert.deepEqual(c.revealed, [true])
})

test('a jump in a narrow window collapses the column and the next expand is not fullscreen because of the jump', async () => {
  const c = column({ expanded: true, mode: 'push', narrow: true })
  await c.jump()
  assert.deepEqual(c.state, { expanded: false, mode: 'push', narrow: true })
  c.state.narrow = false
  c.state.expanded = true
  assert.equal(c.state.mode, 'push')
})

test('a jump beside an open or collapsed column leaves the layout alone', async () => {
  for (const start of [{ expanded: true, mode: 'push', narrow: false }, { expanded: false, mode: 'fullscreen', narrow: false }] as const) {
    const c = column(start)
    await c.jump()
    assert.deepEqual(c.state, start)
    assert.deepEqual(c.notices, [])
  }
})
