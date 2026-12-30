import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { CHANGES_CONFIRM, pathView, type ChangedFile, type ExplainInput } from '../src/shared/code.ts'
import type { TopicSummary } from '../src/shared/protocol.ts'
import { blockedReasons, explainOnce, initialSelection, load, needsPicker, previousLecture, recipient, selectable, selectedPaths,
  type ChangeSummary } from '../src/client/entry/changes.ts'
import { modelLabel } from '../src/client/model.ts'

const small: ChangeSummary = {
  state: 'ready', origin: { kind: 'turn', turn: 4, seq: 81 }, total: 3, added: 17, deleted: 0,
  files: [
    { index: 0, path: 'main.ts', added: 15, deleted: 0 },
    { index: 1, path: 'app.min.js', added: 1, deleted: 0, omitted: 'generated' },
    { index: 2, path: 'credentials.json', added: 1, deleted: 0, omitted: 'private' },
  ],
}

test('his eleven documents and scripts are all ticked; more than 1,500 lines ticks what fits and never leaves nothing to tick', () => {
  const eleven: ChangedFile[] = Array.from({ length: 11 }, (_, index) => ({ index, path: `/home/me/Fly2Twin-VLN/proposals/p${index}.md`, added: 27, deleted: 36 }))
  const summary = { ...small, files: eleven, total: 11, added: 300, deleted: 400 }
  assert.deepEqual(initialSelection(summary), eleven.map(file => file.index))
  const big = eleven.map(file => ({ ...file, added: 150, deleted: 150 }))
  const ticked = initialSelection({ ...summary, files: big })
  assert.deepEqual(ticked, [0, 1, 2, 3, 4])
  assert.deepEqual(load(big, new Set(ticked)), { lines: 1500, over: false })
  assert.deepEqual(load(big, new Set([...ticked, 5])), { lines: 1800, over: true })
  const huge = [{ index: 0, path: 'a.md', added: 2400, deleted: 0 }, { index: 1, path: 'b.md', added: 9, deleted: 1 }]
  assert.deepEqual(initialSelection({ ...summary, files: huge }), [1], 'one large file never crowds out the rest')
  assert.deepEqual(initialSelection({ ...summary, files: huge.slice(0, 1) }), [0], 'a lone large file still fits')
  assert.equal(load(huge, new Set([0])).over, false)
})

test('the picker names only the reasons that occur, most frequent first', () => {
  const files: ChangedFile[] = [{ index: 0, path: 'a.md', added: 1, deleted: 0, omitted: 'secret', line: 37 },
    { index: 1, path: 'b.bin', added: 0, deleted: 0, omitted: 'binary' }, { index: 2, path: 'c.md', added: 1, deleted: 0, omitted: 'secret' },
    { index: 3, path: 'd.min.js', added: 1, deleted: 0, omitted: 'generated' }, { index: 4, path: 'e.md', added: 1, deleted: 0 }]
  assert.deepEqual(blockedReasons(files), [['secret', 2], ['binary', 1]])
})

test('paths are short when every file lies in one other folder, and unambiguous when two folders are involved', () => {
  const home = '/home/misaka'
  const one = pathView(['/home/misaka/Fly2Twin-VLN/README.md', '/home/misaka/Fly2Twin-VLN/survey/scripts/fetch.py'], home)
  assert.equal(one.base, '~/Fly2Twin-VLN')
  assert.equal(one.short('/home/misaka/Fly2Twin-VLN/survey/scripts/fetch.py'), 'survey/scripts/fetch.py')
  const two = pathView(['src/main.py', '/home/misaka/Fly2Twin-VLN/README.md'], home)
  assert.equal(two.base, undefined)
  assert.deepEqual(['src/main.py', '/home/misaka/Fly2Twin-VLN/README.md'].map(two.short), ['src/main.py', '~/Fly2Twin-VLN/README.md'])
  assert.equal(pathView(['src/main.py']).short('src/main.py'), 'src/main.py')
  assert.equal(pathView(['/a.md', '/b.md']).base, undefined, 'never the filesystem root')
  assert.equal(pathView(['C:/a.md', 'D:/b.md']).base, undefined, 'never across drives')
  assert.equal(pathView(['D:/work/x/a.md', 'D:/work/x/b/c.md']).base, 'D:/work/x')
})

test('explicit confirmation starts at the full summary thresholds, even for a short visible list', () => {
  assert.equal(needsPicker(small), false)
  assert.equal(needsPicker({ ...small, total: CHANGES_CONFIRM.files }), true)
  assert.equal(needsPicker({ ...small, deleted: CHANGES_CONFIRM.lines - small.added }), true)
  assert.equal(needsPicker({ ...small, deleted: CHANGES_CONFIRM.lines - small.added - 1 }), false)
  assert.equal(needsPicker({ ...small, files: small.files.slice(1) }), true)
  assert.deepEqual(initialSelection(small), [0])
  assert.deepEqual(small.files.map(selectable), [true, true, false])
})

test('a rebuilt comparison keeps ticks by path only, never by a reused index', () => {
  const paths = selectedPaths(small, [0, 1])
  const files = [...small.files].reverse().map((file, index) => ({ ...file, index }))
  assert.deepEqual(files.filter(file => selectable(file) && paths.has(file.path)).map(file => file.index), [1, 2])
  assert.equal(selectedPaths(undefined, [0]).size, 0)
})

test('reopen the newest matching lecture, not another turn, a Git comparison or a pending deletion', () => {
  const first: TopicSummary = { topicId: 'one', sourceId: 'source', title: 'Change', titleSource: 'user', createdAt: 1,
    updatedAt: 10, archived: false, running: false, attention: false, code: small.origin }
  const second = { ...first, topicId: 'two', createdAt: 2 }
  assert.equal(previousLecture([first, second, { ...second, createdAt: 3, deletionPending: true },
    { ...second, createdAt: 4, code: { kind: 'uncommitted' } }], 81), second)
  assert.equal(previousLecture([first], 80), undefined)
})

test('uncertain delivery never auto-retries and preserves the exact id, title and file indexes across remounts', async () => {
  const input: ExplainInput = { sourceId: 'source', origin: { kind: 'turn', seq: 81 }, requestId: randomUUID(),
    title: 'Changes in turn 4', files: [0, 1], rebuilt: true }
  const pending = new Map<string, ExplainInput>()
  const attempts: ExplainInput[] = []
  const send = async (request: ExplainInput) => {
    attempts.push(request)
    if (attempts.length === 1) throw new Error('Disconnected')
    return { accepted: true, topicId: 'one' } as const
  }
  await assert.rejects(explainOnce(pending, 'source:81', send, input), /Disconnected/)
  assert.deepEqual(attempts, [input])
  assert.equal(pending.get('source:81'), input)
  await explainOnce(pending, 'source:81', send, pending.get('source:81')!)
  assert.deepEqual(attempts, [input, input])
  assert.equal(pending.size, 0)
})

test('model labels use the configured Topic route or projected source route and disambiguate duplicate providers', () => {
  const model = { provider: 'primary', model: 'v1/flash' }
  const group = { id: 'primary', name: 'Primary', models: [{ id: 'v1/flash', name: 'Flash' }] }
  const directory = { current: model, groups: [group] }
  assert.equal(recipient('', undefined), undefined)
  assert.equal(recipient('', { next: model }), 'primary/v1/flash')
  assert.equal(recipient('', undefined, directory), 'Flash')
  assert.equal(recipient('other/flash', { next: model }, directory), 'other/flash')
  assert.equal(recipient('primary/v1/flash', undefined, directory), 'Flash')
  assert.equal(modelLabel(model, [group, { ...group, id: 'other' }]), 'Flash (Primary)')
})
