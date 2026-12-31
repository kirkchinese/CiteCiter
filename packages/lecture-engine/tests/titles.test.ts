/** Citer writes the scene's title in the title-* layouts: from the first frame, at no cost in time, yielding to the model. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall } from '../src/engine/call.ts'
import { EMPTY_LECTURE, sceneModel } from '../src/engine/state.ts'
import { timeScene } from '../src/engine/timeline.ts'
import { frameAt } from '../src/engine/frame.ts'
import { displayList } from '../src/engine/display.ts'
import { inspect } from '../src/engine/report.ts'
import { LectureProjection } from '../src/projection/fold.ts'
import type { GlyphRun } from '../src/engine/model.ts'
import type { LectureCallMeta } from '../src/protocol/types.ts'
import { options } from './helpers.ts'

const beat = { say: '我们开始。', do: [{ op: 'write', id: 'w', text: '第一条' }] }
const call = (scene: object, beats: object[] = [beat]) => acceptCall(EMPTY_LECTURE, { scene, beats }, options)
const runs = (state: ReturnType<typeof call>['state']) => state.scenes[0]!.live.get('title')?.model.inks.flatMap(i => i.t === 'glyphs' ? [i.run] : []) ?? []
const lines = (r: readonly GlyphRun[]) => new Set(r.map(x => Math.round(x.y))).size

test('the title of a title-* scene stands on the board from the first frame and costs no time', () => {
  for (const layout of [undefined, 'title-main', 'title-2col', 'title-main-side']) {
    const outcome = call({ title: '为什么别的队总是更快？', ...(layout === undefined ? {} : { layout }) })
    assert.equal(outcome.accepted, 1, outcome.rejection?.message)
    const timed = timeScene(sceneModel(outcome.state.scenes[0]!))
    const first = displayList(timed, frameAt(timed, 0))
    assert.ok(first.elements.some(e => e.key === 'title:0' && e.alpha > 0), `${layout}: the first frame shows the title`)
    const title = outcome.state.scenes[0]!.live.get('title')!
    const region = outcome.state.scenes[0]!.regions.get('title')!.rect
    // Centred in its region, one line, large.
    assert.ok(Math.abs(title.box[0] + title.box[2] / 2 - (region[0] + region[2] / 2)) <= 1, `${title.box} centred in ${region}`)
    assert.equal(lines(runs(outcome.state)), 1)
    assert.ok(runs(outcome.state).every(r => r.size === 60))
    // No time: the same beat without a title takes as long.
    const plain = call({ title: '为什么别的队总是更快？', layout: 'full' })
    assert.deepEqual(outcome.meta.beats.map(b => [b.ms, b.actions]), plain.meta.beats.map(b => [b.ms, b.actions]))
    assert.match(inspect(timed).text, /title\s+text\s+\S+\s+"为什么别的队总是更快？"/u)
  }
  for (const layout of ['full', 'grid-2x2']) assert.equal(call({ title: 'T', layout }).state.scenes[0]!.live.has('title'), false, layout)
})

test('a long title shrinks to body size on one line, then wraps; TeX, bold and control characters are harmless', () => {
  const long = call({ title: '一个相当长的标题：它在一行里放不下大号字，但正文字号还放得下的那种长度啊' })
  assert.equal(lines(runs(long.state)), 1)
  assert.ok(runs(long.state).every(r => r.size < 60 && r.size >= 38), `${runs(long.state).map(r => r.size)}`)
  const longer = call({ title: '非常非常长的标题'.repeat(8) })
  assert.equal(lines(runs(longer.state)), 2)
  const rich = call({ title: '**勾股定理**：$a^2+b^2=c^2$\n第二行\u0007结束' })
  const r = runs(rich.state)
  assert.equal(lines(r), 1)
  assert.ok(r.some(x => x.font === 'math'), 'TeX is typeset')
  assert.ok(r.some(x => x.bold === true), 'bold works')
  assert.ok(!rich.state.scenes[0]!.live.get('title')!.model.text.includes('\u0007'))
})

test('a first beat that writes its own title takes the place of Citer\'s; later beats are told it is there', () => {
  for (const own of [
    { op: 'write', id: 'mine', text: '我的标题', in: 'title' },
    { op: 'write', id: 'mine', text: '我的标题', cells: 'C1:N1' },
    { op: 'write', id: 'title', text: '我的标题' },
  ]) {
    const outcome = call({ title: 'T' }, [{ do: [own] }])
    assert.equal(outcome.accepted, 1, outcome.rejection?.message)
    const live = outcome.state.scenes[0]!.live
    assert.ok(own.id === 'title' ? live.get('title')!.model.byCiter !== true : !live.has('title'), JSON.stringify(own))
    const timed = timeScene(sceneModel(outcome.state.scenes[0]!))
    assert.ok(!displayList(timed, frameAt(timed, 0)).elements.some(e => e.key === 'title:0' && e.ops.length > 0 && own.id !== 'title'), 'no title in the first frame')
  }
  const later = call({ title: '为什么别的队总是更快？' }, [beat, { do: [{ op: 'write', id: 'x', text: '压在标题上', cells: 'F1:K1' }] }, { do: [{ op: 'write', id: 'title', text: '再写一个' }] }])
  assert.equal(later.accepted, 2)
  assert.ok(later.warnings.some(w => /overlaps title/u.test(w)), later.warnings.join('; '))
  assert.match(later.rejection?.message ?? '', /"title" is the scene's title, which Citer wrote/u)
  // An ordinary element: marked, pointed at and erased like the model's own writing.
  const used = call({ title: 'T' }, [{ do: [{ op: 'mark', target: 'title', as: 'underline' }, { op: 'point', target: 'title' }, { op: 'erase', targets: ['title'] }] }])
  assert.equal(used.accepted, 1, used.rejection?.message)
})

test('lectures of earlier engines show no title that was not there', () => {
  const fresh = call({ title: 'T' })
  const meta = JSON.parse(JSON.stringify({ ...fresh.meta, engine: 'lecture-engine@0.6.0' })) as LectureCallMeta
  const folded = new LectureProjection(options).apply({ callId: 'c', args: { scene: { title: 'T' }, beats: [beat] }, meta })
  assert.equal(folded.recomputed, false)
  assert.equal(folded.outcome.state.scenes[0]!.live.has('title'), false)
})
