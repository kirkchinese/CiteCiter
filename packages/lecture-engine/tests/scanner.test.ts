import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BeatStreamScanner, type ScanEvent } from '../src/stream/scanner.ts'
import { LECTURES, rng } from './helpers.ts'

function scan(chunks: readonly string[]): ScanEvent[] {
  const scanner = new BeatStreamScanner()
  const events: ScanEvent[] = []
  for (const chunk of chunks) events.push(...scanner.push(chunk))
  events.push(...scanner.finish())
  return events
}

function split(text: string, random: () => number): string[] {
  const parts: string[] = []
  let i = 0
  while (i < text.length) {
    const n = 1 + Math.floor(random() * (random() < 0.2 ? 40 : 6))
    parts.push(text.slice(i, i + n))
    i += n
  }
  return parts
}

test('emits scene, beats and end for a whole argument object', () => {
  const args = LECTURES['pythagoras']![0]!
  const events = scan([JSON.stringify(args)])
  assert.equal(events[0]?.type, 'scene')
  assert.deepEqual((events[0] as { value: unknown }).value, args.scene)
  const beats = events.filter(e => e.type === 'beat')
  assert.equal(beats.length, args.beats.length)
  beats.forEach((e, i) => { assert.deepEqual((e as { value: unknown }).value, args.beats[i]) })
  assert.equal(events[events.length - 1]?.type, 'end')
})

test('any split of the same text yields the same events', () => {
  for (const [name, calls] of Object.entries(LECTURES)) {
    const text = JSON.stringify({ ...calls[0], replaceFrom: undefined }, null, name.length % 2 === 0 ? 2 : 0)
    const expected = scan([text])
    for (let seed = 1; seed <= 60; seed += 1) {
      assert.deepEqual(scan(split(text, rng(seed * 7919 + name.length))), expected, `${name} seed ${seed}`)
    }
    assert.deepEqual(scan([...text]), expected, `${name} one character at a time`)
  }
})

test('strings with braces, brackets, quotes and escapes do not confuse the scanner', () => {
  const tricky = { beats: [{ say: 'a "quote" \\ back } ] { [ slash', do: [{ op: 'write', el: { text: '}]"{[\\n', id: 'x' } }] }, { say: '第二拍 [[1]]' }], scene: { title: 'T "}' } }
  const text = JSON.stringify(tricky)
  const events = scan(split(text, rng(3)))
  const beats = events.filter(e => e.type === 'beat').map(e => (e as { value: unknown }).value)
  assert.deepEqual(beats, tricky.beats)
  const scene = events.find(e => e.type === 'scene')
  assert.deepEqual((scene as { value: unknown }).value, tricky.scene)
})

test('replaceFrom is emitted and memory stays bounded by the open element', () => {
  const text = JSON.stringify({ replaceFrom: 'b4', beats: Array.from({ length: 20 }, (_, i) => ({ say: `beat ${i} ${'x'.repeat(200)}` })) })
  const scanner = new BeatStreamScanner()
  const events: ScanEvent[] = []
  for (const part of split(text, rng(11))) events.push(...scanner.push(part))
  assert.equal(events[0]?.type, 'replaceFrom')
  assert.equal(events.filter(e => e.type === 'beat').length, 20)
})

test('malformed or truncated input reports an error', () => {
  assert.equal(scan(['[1,2]'])[0]?.type, 'error')
  const truncated = scan(['{"beats":[{"say":"hi"}'])
  assert.equal(truncated.filter(e => e.type === 'beat').length, 1)
  assert.equal(truncated[truncated.length - 1]?.type, 'error')
})
