import assert from 'node:assert/strict'
import test from 'node:test'
import { transcriptRows } from '../lib/types/client/components/transcript-rows.js'
import { bindTranscript } from '../lib/types/client/transcript-position.js'

test('streaming creates only the changed row and preserves historical element identity', () => {
  let renders = 0
  const project = transcriptRows(message => ({ message, revision: ++renders }))
  const history = Array.from({ length: 10_000 }, (_, id) => ({ role: 'assistant', id: String(id), text: 'answer' }))
  const stream = text => project([...history, { role: 'assistant', id: 'live', text }], false)
  const initial = stream('a')
  const next = stream('ab')
  assert.equal(renders, 10_002)
  assert.ok(history.every((_, i) => initial[i] === next[i]))
  assert.equal(next.at(-1).message.text, 'ab')
})

test('child tool changes invalidate their parent; context and orphan visibility stay reversible', () => {
  const project = transcriptRows((message, children) => ({ message, children }))
  const parent = { role: 'tool', id: 'parent' }
  const child = { role: 'tool', id: 'child', parentCallId: parent.id }
  const context = { role: 'context', id: 'runtime' }
  const rows = [context, child, parent]
  const first = project(rows, true)
  assert.equal(first.length, 2)
  assert.deepEqual(project(rows, false), [first[1]])
  assert.equal(project(rows, true)[1], first[1])
  const completed = { ...child, status: 'done' }
  assert.deepEqual(project([parent, completed], false)[0].children, [completed])
  assert.deepEqual(project([parent], false)[0].children, [])
  assert.equal(project([child], false)[0].message, child)
})

test('scroll capture is logarithmic and reflow restores the same fractional anchor without rescanning', t => {
  let reads = 0
  let mutations
  let observed = 0
  class Row {
    constructor(index) { this.index = index; this.offsetHeight = 40; this.shift = 0 }
    get offsetTop() { reads++; return this.index * 40 + this.shift }
    getAttribute() { return String(this.index) }
    hasAttribute() { return true }
  }
  const globals = {
    HTMLElement: Row,
    ResizeObserver: class { observe() { observed++ } unobserve() { observed-- } disconnect() {} },
    MutationObserver: class { constructor(callback) { mutations = callback } observe() {} disconnect() {} },
  }
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => { if (original) Object.defineProperty(globalThis, key, original); else delete globalThis[key] })
  }
  const children = Array.from({ length: 10_000 }, (_, i) => new Row(i))
  const node = { children, scrollTop: 0, scrollHeight: 400_000, clientHeight: 400, clientWidth: 400 }
  let position
  const binding = bindTranscript(node, () => position, value => { position = value })
  node.scrollTop = 9000 * 40 + 10
  binding.scroll()
  assert.equal(position.anchor, '9000')
  assert.equal(position.offset, 0.25)
  assert.ok(reads <= 16)
  reads = 0
  children[9000].shift = 50
  children[9000].offsetHeight = 80
  binding.reconcile()
  assert.equal(node.scrollTop, 9000 * 40 + 70)
  assert.equal(reads, 1)
  const replacement = new Row(9000)
  mutations([{ removedNodes: children.splice(9000, 1, replacement), addedNodes: [replacement] }])
  assert.equal(observed, children.length + 1)
  assert.equal(node.scrollTop, 9000 * 40 + 10)
  node.scrollTop = node.scrollHeight - node.clientHeight - 20
  binding.scroll()
  assert.equal(position.follow, true)
  node.scrollHeight += 100
  binding.reconcile()
  assert.equal(node.scrollTop, node.scrollHeight)
  binding.dispose()
})
