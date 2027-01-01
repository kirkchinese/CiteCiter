import assert from 'node:assert/strict'
import test from 'node:test'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { routeDrops, type DragSide } from '../../src/client/topic/drop-route.ts'

type Listener = (event: DragEvent) => void

/** A window with DSH's listeners on the document between its capturing and its bubbling ones. */
function page() {
  const capturing = new Map<string, Set<Listener>>(), bubbling = new Map<string, Set<Listener>>()
  const timers: (() => void)[] = [], blocked = new Map<string, { reason: string }>(), took: string[] = []
  const of = (map: typeof capturing, type: string) => map.get(type) ?? map.set(type, new Set()).get(type)!
  const view = {
    addEventListener: (type: string, listener: Listener, capture?: boolean) => { of(capture ? capturing : bubbling, type).add(listener) },
    removeEventListener: (type: string, listener: Listener, capture?: boolean) => { of(capture ? capturing : bubbling, type).delete(listener) },
    setTimeout: (run: () => void) => timers.push(run),
  } as unknown as Pick<Window, 'addEventListener' | 'removeEventListener' | 'setTimeout'>
  const blocks = {
    set: (id: SessionId, block: { reason: string } | undefined) => { if (block) blocked.set(id, block); else blocked.delete(id) },
    storeFor: (id: SessionId) => ({ getSnapshot: () => blocked.get(id) }),
  } as unknown as Parameters<typeof routeDrops>[1]['blocks']
  const composers = ['main', 'topic', 'other']
  const fire = (type: string, x: number, { kind = 'Files', reaches = true, relatedTarget = null as unknown } = {}) => {
    const event = { clientX: x, clientY: 5, relatedTarget, dataTransfer: { types: kind ? [kind] : [] } } as unknown as DragEvent
    for (const listener of [...of(capturing, type)]) listener(event)
    if (!reaches) return
    if (type === 'drop' && kind) for (const id of composers) if (!blocked.has(id)) took.push(id)
    for (const listener of [...of(bubbling, type)]) listener(event)
  }
  const listeners = () => [...capturing.values(), ...bubbling.values()].reduce((sum, set) => sum + set.size, 0)
  return { view, blocks, blocked, timers, fire, listeners, took: () => took.splice(0) }
}

/** The main conversation left of 100, the Topic from 100 to 200, another Topic right of it. */
function seat(world: ReturnType<typeof page>, id = 'topic', from = 100, to = 200, shows = () => true) {
  const reports: (DragSide | undefined)[] = []
  const stop = routeDrops(world.view, { topicId: id as SessionId, sourceId: 'main' as SessionId, blocks: world.blocks,
    side: ({ clientX }) => shows() && clientX >= from && clientX < to ? 'in' : 'out', flush: change => { change() }, report: side => { reports.push(side) } })
  return { stop, reports }
}

test('a dropped file goes to the composer of its side only, and every composer takes the next one again', () => {
  const world = page()
  const first = seat(world), second = seat(world, 'other', 200, 300)
  world.fire('drop', 150)
  assert.deepEqual(world.took(), ['topic'])
  assert.equal(world.blocked.size, 0, 'nothing stays blocked')
  world.fire('drop', 50)
  assert.deepEqual(world.took(), ['main'])
  world.fire('drop', 250)
  assert.deepEqual(world.took(), ['other'])
  world.fire('drop', 150, { kind: 'application/x-dsh-file' })
  assert.deepEqual(world.took(), ['topic'], 'a picture dragged from a transcript as well')
  world.timers.forEach(run => { run() })
  assert.equal(world.blocked.size, 0)
  first.stop(); second.stop()
  assert.equal(world.listeners(), 0)
})

test('a Topic behind another tab takes nothing', () => {
  const world = page()
  seat(world, 'topic', 100, 200, () => false)
  seat(world, 'other', 200, 300)
  world.fire('drop', 150)
  assert.deepEqual(world.took(), ['main'])
})

test('a block is lifted when the drop never reaches the document, and another feature keeps its own', () => {
  const world = page()
  const { stop } = seat(world)
  world.fire('drop', 150, { reaches: false })
  assert.equal(world.blocked.size, 1)
  world.timers.forEach(run => { run() })
  assert.equal(world.blocked.size, 0)
  world.blocks.set('topic' as SessionId, { reason: 'busy' })
  world.fire('drop', 50)
  assert.equal(world.blocked.get('topic')?.reason, 'busy')
  world.blocks.set('topic' as SessionId, undefined)
  world.fire('drop', 150, { reaches: false })
  stop()
  assert.equal(world.blocked.size, 0, 'also when the Topic closes in between')
  assert.equal(world.listeners(), 0)
})

test('the mark follows file drags only and goes when the drag leaves the window or ends', () => {
  const world = page()
  const { reports } = seat(world)
  world.fire('dragover', 150, { kind: 'text/plain' })
  world.fire('drop', 150, { kind: '' })
  assert.deepEqual(reports.splice(0), [undefined])
  world.fire('dragover', 150); world.fire('dragover', 50)
  world.fire('dragleave', 50, { relatedTarget: {} })
  assert.deepEqual(reports.splice(0), ['in', 'out'])
  world.fire('dragleave', 0); world.fire('dragover', 150); world.fire('dragend', 0)
  assert.deepEqual(reports, [undefined, 'in', undefined])
})
