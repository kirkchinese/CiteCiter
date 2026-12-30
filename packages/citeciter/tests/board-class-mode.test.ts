import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PanelRect } from '../src/client/board/board-placement.ts'
import { classModes, type BoardPlace } from '../src/client/board/class-mode.ts'

const RECT: PanelRect = { x: 16, y: 56, width: 849, height: 600 }

/** A one-board model of DSH's column: the verbs change it the way DSH's store does. */
function column(start: { expanded: boolean; fullscreen: boolean; floating: boolean }) {
  const state = { ...start, rect: start.floating ? RECT as PanelRect | undefined : undefined, visible: true, mounted: 'source', pane: start.floating ? 'float2' : 'pane1' }
  const calls: string[] = []
  const modes = classModes({
    mounted: () => state.mounted,
    float(_tab, rect) { calls.push('float'); Object.assign(state, { floating: true, rect, pane: 'float3' }) },
    dock() { calls.push('dock'); Object.assign(state, { floating: false, rect: undefined, expanded: true, pane: 'pane1' }) },
    enterFullscreen() { calls.push('enter'); Object.assign(state, { fullscreen: true, expanded: true }) },
    exitFullscreen() { calls.push('exit'); if (state.expanded) state.fullscreen = false },
    collapse() { calls.push('collapse'); state.expanded = false },
  })
  const place = (): BoardPlace => ({ sessionId: 'source', tabId: 'tab3', paneId: state.pane, floating: state.floating,
    visible: state.visible, expanded: state.expanded, fullscreen: state.fullscreen })
  const layout = () => ({ expanded: state.expanded, fullscreen: state.fullscreen, floating: state.floating, rect: state.rect })
  const enter = () => {
    modes.enter('k', place(), state.floating ? state.rect : undefined)
    modes.observe('k', place())
    assert.equal(state.fullscreen && !state.floating, true, 'class mode shows the board docked and fullscreen')
  }
  return { state, calls, modes, place, layout, enter }
}

for (const [name, start] of [
  ['docked', { expanded: true, fullscreen: false, floating: false }],
  ['floating over an open column', { expanded: true, fullscreen: false, floating: true }],
  ['floating over a collapsed column', { expanded: false, fullscreen: false, floating: true }],
  ['floating over his own fullscreen', { expanded: true, fullscreen: true, floating: true }],
] as const) {
  test(`leaving class mode, from a board ${name}, restores the layout it began with`, () => {
    const c = column(start)
    const before = c.layout()
    c.enter()
    c.modes.leave('k')
    assert.deepEqual(c.layout(), before)
    assert.equal(c.modes.entered('k'), false)
  })

  test(`another tab in the board's place, from a board ${name}, leaves Citer's fullscreen and keeps the column open`, () => {
    const c = column(start)
    const before = c.layout()
    c.enter()
    c.state.visible = false
    c.modes.observe('k', c.place())
    assert.deepEqual(c.layout(), { ...before, expanded: true })
  })

  test(`closing the board in class mode, from a board ${name}, gives the column back as it was`, () => {
    const c = column(start)
    const before = c.layout()
    c.enter()
    c.modes.closed('k')
    assert.equal(c.state.fullscreen, before.fullscreen)
    assert.equal(c.state.expanded, before.expanded)
  })
}

test('DSH\'s own exit from fullscreen floats the board back and collapses the column as before', () => {
  const c = column({ expanded: false, fullscreen: false, floating: true })
  c.enter()
  c.state.fullscreen = false
  c.modes.observe('k', c.place())
  assert.deepEqual(c.layout(), { expanded: false, fullscreen: false, floating: true, rect: RECT })
  assert.deepEqual(c.calls, ['dock', 'enter', 'float', 'collapse'])
})

test('a board he moved himself during class mode is left where he put it', () => {
  const c = column({ expanded: true, fullscreen: false, floating: true })
  c.enter()
  c.state.pane = 'pane2'
  c.modes.observe('k', c.place())
  assert.equal(c.modes.entered('k'), false)
  c.modes.leave('k')
  assert.deepEqual(c.calls, ['dock', 'enter'])
})

test('nothing moves while another conversation is on screen, and the record waits for it', () => {
  const c = column({ expanded: true, fullscreen: false, floating: false })
  c.enter()
  c.state.mounted = 'other'
  c.state.visible = false
  c.modes.observe('k', c.place())
  assert.equal(c.modes.entered('k'), true)
  assert.deepEqual(c.calls, ['enter'])
})

test('the first look after entering waits for the docking and the fullscreen to render', () => {
  const c = column({ expanded: true, fullscreen: false, floating: true })
  const stale = c.place()
  c.modes.enter('k', stale, RECT)
  c.modes.observe('k', stale)
  assert.equal(c.modes.entered('k'), true)
  c.modes.observe('k', c.place())
  c.modes.leave('k')
  assert.deepEqual(c.layout(), { expanded: true, fullscreen: false, floating: true, rect: RECT })
})
