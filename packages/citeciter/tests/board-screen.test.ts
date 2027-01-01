import { test } from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { BoardHost } from '../src/host/board/feature.ts'
import type { TopicHost } from '../src/host/feature.ts'
import type { ScreenOptions } from '../src/shared/board.ts'

const options: ScreenOptions = { language: 'zh', captions: true, speed: 1, motion: 'full', countdown: 30 }

async function fixture(ticketMs = 15000, graceMs = 30000, extra: string[] = [], audioBytes = 16) {
  let leases = 0
  let billed = 0
  let voice = true
  const provider = { id: 'mock', availability: { phase: 'available' }, name: 'test', voices: [], info: { audio: { sampleRate: 8000 } } }
  const tts = { snapshot: () => ({ selected: 'mock', providers: [provider] }), resolve: () => ({ provider }), async *synthesize() { billed++; yield Buffer.alloc(audioBytes) } }
  const host = new BoardHost({ ctx: { get: () => tts, logger: { warn() {} } } as never, voiceEnabled: () => voice,
    topicHost: { decorate() {}, async lease() { leases++; return { release() { leases-- } } } } as unknown as TopicHost,
    screenTimeouts: { ticketMs, graceMs } })
  const fold = host.feature().fold!
  const controller = new AbortController()
  const subscribers = []
  for (const id of ['alpha', 'beta']) {
    fold.restored(id, [])
    const args = { scene: { title: id }, beats: [
      { say: `read ${id}`, do: [{ op: 'write', el: { text: 'visible', style: 'ignored secret' } }] },
      ...extra.map(say => ({ say })),
      { say: 'rejected secret', do: [{ op: 'bad' }] },
    ], extra: 'not lecture data' }
    const result = await host.lecture(id)!.execute('call', args)
    fold.appended(id, { type: 'tool/call', data: { name: 'board_lecture', callId: 'call', arguments: JSON.stringify(args) } } as never)
    fold.appended(id, { type: 'tool/result', data: { message: { toolCallId: 'call' }, meta: result.meta } } as never)
    const follow = host.follow(id, controller.signal, 'desktop')
    await follow.next()
    subscribers.push(follow)
  }
  return { host, fold, controller, subscribers, leases: () => leases, billed: () => billed, mute: () => { voice = false },
    open: async (topic = 'alpha') => new URL(await host.openScreen(topic, 'desktop', options, controller.signal)),
    close() { controller.abort(); host.close() } }
}

function post(url: URL, route: string, token = url.hash.slice(1), origin = url.origin, body = '') {
  return fetch(url.origin + route, { method: 'POST', headers: { origin, authorization: `Bearer ${token}` }, body })
}

async function watch(url: URL, secret?: string) {
  const response = await post(url, '/watch', secret)
  assert.equal(response.status, 200)
  const token = response.headers.get('x-citer-session')!
  assert.ok(token && !url.hash.includes(token))
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  async function read() {
    while (!pending.includes('\n')) {
      const part = await reader.read()
      if (part.done) throw new Error('stream ended unexpectedly')
      pending += part.value
    }
    const at = pending.indexOf('\n')
    const line = pending.slice(0, at)
    pending = pending.slice(at + 1)
    return JSON.parse(line)
  }
  return { read, token, cancel: () => reader.cancel() }
}

test('screen: only a board follower may launch; strict Host, Origin and one-use, Topic-bound tickets', async t => {
  const f = await fixture()
  t.after(() => f.close())
  await assert.rejects(f.host.openScreen('alpha', 'absent', options, f.controller.signal))
  const a = await f.open(), b = await f.open('beta')
  assert.equal(a.hostname, '127.0.0.1')
  assert.equal(a.search, '')
  assert.equal(f.leases(), 2)
  const shell = await fetch(a)
  assert.match(shell.headers.get('content-security-policy')!, /frame-ancestors 'none'/u)
  assert.doesNotMatch(await shell.text(), /alpha|beta|read |session-|__DSH_BOOT__/u)
  const status = await new Promise<number | undefined>((resolve, reject) => {
    request(a, { headers: { Host: 'other.example' } }, r => { r.resume(); resolve(r.statusCode) }).on('error', reject).end()
  })
  assert.equal(status, 403)
  assert.equal((await post(a, '/watch', undefined, 'https://other.example')).status, 403)
  assert.equal((await post(a, '/watch', undefined, 'null')).status, 403)
  assert.equal((await fetch(`${a.origin}/watch`, { method: 'POST', headers: { authorization: `Bearer ${a.hash.slice(1)}` } })).status, 403)
  assert.equal((await fetch(`${a.origin}/watch`, { method: 'OPTIONS', headers: { origin: a.origin } })).status, 403)
  assert.equal((await post(b, '/watch', a.hash.slice(1))).status, 403)
  assert.equal((await post(a, '/watch?topicId=beta')).status, 404)
  const page = await watch(a)
  const baseline = await page.read()
  assert.equal(baseline.type, 'baseline')
  assert.match(JSON.stringify(baseline), /read alpha/u)
  assert.match(JSON.stringify(baseline), /visible/u)
  assert.doesNotMatch(JSON.stringify(baseline), /secret|beta|not lecture data/u)
  assert.equal((await post(a, '/watch')).status, 403)
  assert.equal((await post(a, '/watch', page.token)).status, 403)
  assert.equal((await post(b, '/claim', page.token)).status, 403)
  assert.equal((await post(a, '/profileAnswer', page.token)).status, 404)
  assert.equal((await post(a, '/speak', page.token, a.origin, 'x'.repeat(1601))).status, 413)
  assert.equal((await post(a, '/speak', page.token, a.origin, 'read alpha')).status, 403)
  assert.equal((await post(a, '/claim', page.token)).status, 204)
  assert.equal((await post(a, '/speak', page.token, a.origin, 'read beta')).status, 403)
  assert.match(await (await post(a, '/speak', page.token, a.origin, 'read alpha')).text(), /"audio"/u)
  assert.equal(f.billed(), 1)
  assert.equal(f.host.lecture('alpha')!.speaker('desktop'), 'browser')
  f.host.claimVoice('alpha', 'desktop')
  assert.equal((await post(a, '/speak', page.token, a.origin, 'read alpha')).status, 403)
  assert.equal(f.billed(), 1)
})

test('screen: concurrent launches settle both RPCs and only the replacement owns a lease', { timeout: 2500 }, async t => {
  const f = await fixture()
  t.after(() => f.close())
  const [previous, current] = await Promise.allSettled([f.open(), f.open()])
  assert.equal(previous.status, 'rejected')
  assert.equal(current.status, 'fulfilled')
  assert.equal(f.leases(), 1)
  f.host.closeScreen('alpha', 'desktop')
  assert.equal(f.leases(), 0)
})

test('screen: material updates and file keys belong to this lecture and its current viewing session only', async t => {
  const f = await fixture()
  t.after(() => f.close())
  const board = f.host.lecture('alpha')!
  const file = { key: 'f1', path: 'x.ts', lang: 'ts', body: 'full' as const, status: 'added' as const, added: 1, deleted: 0, hunks: [] }
  const material = { id: crypto.randomUUID(), origin: { kind: 'uncommitted' as const }, total: 1, added: 1, deleted: 0, files: [file] }
  const seen: string[] = []
  board.bindCode(undefined, async () => material, async key => { seen.push(key); return { file: key, rows: [{ kind: 'add', new: 1, text: 'visible' }] } })
  f.mute()
  const url = await f.open(), second = await f.open('beta')
  const page = await watch(url)
  assert.deepEqual((await page.read()).material, material)
  const body = (key: string, session = page.token) => post(url, '/file', session, url.origin, key)
  assert.equal((await body('f1', url.hash.slice(1))).status, 403)
  assert.equal((await post(second, '/file', page.token, second.origin, 'f1')).status, 403)
  assert.equal((await body('x.ts')).status, 404)
  assert.equal((await body('f2')).status, 404)
  assert.deepEqual(seen, [])
  assert.equal((await body('f1')).status, 200)
  board.material({ ...material, files: [file, { ...file, key: 'f2', path: 'other.ts' }] })
  assert.equal((await page.read()).type, 'material')
  assert.equal((await body('f2')).status, 200)
  assert.deepEqual(seen, ['f1', 'f2'])
})

test('screen: legacy projection strips unknown properties and placeholder HTML from updates too', async t => {
  const f = await fixture()
  t.after(() => f.close())
  const ops = [
    { op: 'set', id: 'a', kind: 'text', content: 'legacy title', style: { color: '#123456', extra: 'secret' }, extra: 'secret' },
    { op: 'set', id: 'b', kind: 'html', content: '<p>secret</p>' },
    { op: 'update', id: 'b', content: 'secret' },
    { op: 'update', id: 'missing', content: 'secret' },
    { op: 'unknown', id: 'secret' },
  ]
  f.fold.appended('alpha', { type: 'tool/call', data: { name: 'blackboard_apply', callId: 'old', arguments: JSON.stringify({ ops }) } } as never)
  f.fold.appended('alpha', { type: 'tool/result', data: { message: { toolCallId: 'old' } } } as never)
  const page = await watch(await f.open())
  const baseline = await page.read()
  assert.match(JSON.stringify(baseline.legacy), /legacy title/u)
  assert.doesNotMatch(JSON.stringify(baseline.legacy), /secret/u)
})

test('screen: a passive reader cannot enable a billed service and still receives subsequent lecture deltas without DSH', async t => {
  const f = await fixture()
  t.after(() => f.close())
  f.mute()
  const url = await f.open(), page = await watch(url)
  await page.read()
  f.controller.abort()
  assert.equal(f.leases(), 1)
  assert.equal((await page.read()).speaker, 'available')
  assert.equal(f.host.lecture('alpha')!.watched, false, 'the browser cannot answer vision inspections')
  assert.equal((await post(url, '/claim', page.token)).status, 409)
  assert.equal((await post(url, '/speak', page.token, url.origin, 'read alpha')).status, 409)
  assert.equal(f.billed(), 0)
  const lecture = f.host.lecture('alpha')!
  lecture.stream({ type: 'start', attemptId: 'a', turn: 1, step: 1 } as never)
  lecture.stream({ type: 'chunk', attemptId: 'a', chunk: { type: 'tool-call-delta', index: 0, id: 'b', name: 'board_lecture',
    argumentsDelta: JSON.stringify({ beats: [{ say: 'latest beat' }] }) } } as never)
  assert.equal((await page.read()).type, 'writing')
  assert.equal((await page.read()).beat.spec.say, 'latest beat')
})

test('screen: replacement and release invalidate old pages, even while their lecture stream stays open', async t => {
  const f = await fixture()
  t.after(() => f.close())
  const url = await f.open(), page = await watch(url)
  await page.read()
  const newer = await f.open()
  assert.equal((await page.read()).reason, 'replaced')
  assert.equal(f.leases(), 1)
  const next = await watch(newer)
  await next.read()
  f.controller.abort()
  assert.equal(f.leases(), 1)
  f.fold.released!('alpha')
  assert.equal((await next.read()).reason, 'released')
  assert.equal(f.leases(), 0)
  await assert.rejects(post(newer, '/claim', next.token))
})

test('screen: an unredeemed ticket expires; disconnect allows one reload, then releases the Topic', async t => {
  const f = await fixture(350, 350)
  t.after(() => f.close())
  const url = await f.open()
  await new Promise(resolve => setTimeout(resolve, 450))
  assert.equal(f.leases(), 0)
  await assert.rejects(post(url, '/watch'))
  const reload = await f.open(), page = await watch(reload)
  await page.read()
  await page.cancel()
  await new Promise(resolve => setTimeout(resolve, 70))
  const next = await watch(reload, page.token)
  assert.notEqual(next.token, page.token)
  await next.read()
  await next.cancel()
  await new Promise(resolve => setTimeout(resolve, 450))
  assert.equal(f.leases(), 0)
  await assert.rejects(post(reload, '/watch', next.token))
})

test('screen: a browser replay after five short DSH beats costs no extra synthesis until Topic release', async t => {
  const beats = Array.from({ length: 5 }, (_, i) => `A short sentence ${i}.`)
  const f = await fixture(15000, 30000, beats)
  t.after(() => f.close())
  const url = await f.open(), page = await watch(url)
  await page.read()
  for (const text of beats) {
    const frames = []
    for await (const value of f.host.speak({ topicId: 'alpha', text }, f.controller.signal, 'desktop')) frames.push(value.type)
    assert.deepEqual(frames, ['format', 'audio'])
  }
  assert.equal(f.billed(), 5)
  assert.equal((await post(url, '/claim', page.token)).status, 204)
  assert.match(await (await post(url, '/speak', page.token, url.origin, beats[0]!)).text(), /audio/u)
  assert.equal(f.billed(), 5)
  const pool = f.host.lecture('alpha')!.audio
  f.host.closeScreen('alpha', 'desktop')
  f.controller.abort()
  assert.equal(pool.cachedBytes, 80, 'completed audio survives closing all boards while the Topic stays resident')
  f.fold.released!('alpha')
  assert.equal(pool.cachedBytes, 0)
})

test('screen: six minutes of actual PCM fit; the seventh minute evicts only the oldest clip', async t => {
  const beats = Array.from({ length: 7 }, (_, i) => `Minute ${i}`)
  const f = await fixture(15000, 30000, beats, 60 * 8_000 * 2)
  t.after(() => f.close())
  const read = async (text: string) => {
    let count = 0
    for await (const value of f.host.speak({ topicId: 'alpha', text }, f.controller.signal, 'desktop')) if (value.type === 'audio') count++
    assert.equal(count, 240)
  }
  for (const text of beats.slice(0, 6)) await read(text)
  await read(beats[0]!)
  assert.equal(f.billed(), 6, 'all six minutes fit')
  await read(beats[6]!)
  assert.equal(f.host.lecture('alpha')!.audio.cachedBytes, 360 * 8_000 * 2)
  await read(beats[0]!)
  assert.equal(f.billed(), 7)
  await read(beats[1]!)
  assert.equal(f.billed(), 8)
})
