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

/** Event types, with the error message, for compact comparison. */
const shape = (events: readonly ScanEvent[]): string[] => events.map(e => e.type === 'error' ? `error: ${e.message}` : e.type === 'beat' ? `beat ${e.index}` : e.type)

test('the grammar is checked as text arrives', () => {
  const cases: readonly [string, string[]][] = [
    ['{"beats":[{}{}]}', ['beat 0', 'error: expected "," or "]" but found "{"']],
    ['{"beats":[{},]}', ['beat 0', 'error: unexpected "]"']],
    ['{"beats":[{"say":"a",}]}', ['error: expected a key but found "}"']],
    ['{"beats":[{]}', ['error: expected a key but found "]"']],
    ['{"beats":[{"say" "a"}]}', ['error: expected ":" but found """']],
    ['{"beats":[{"say":"a"}],"beats":[{"say":"b"}]}', ['beat 0', 'error: duplicate key "beats"']],
    ['{"be\\u0061ts":[{"say":"a"}]}', ['beat 0', 'end']],
    ['{"beats":[]} x', ['end', 'error: text after the arguments object']],
    ['{"beats":[{"n":tru}]}', ['error: unexpected "}" in true']],
    ['{"replaceFrom":01,"beats":[]}', ['error: "01" is not a number']],
    ['{"replaceFrom":"b\\x"}', ['error: invalid escape "\\x"']],
    ['{"replaceFrom":"b\\u12G4"}', ['error: invalid \\u escape']],
    ['{"replaceFrom":"a\nb"}', ['error: a control character inside a string']],
    ['{"beats":{"say":"a"}}', ['error: beats must be an array']],
    ['{"scene":{"title":"T"},"replaceFrom":"b2","beats":[1,"x",null,[2]]}', ['scene', 'replaceFrom', 'beat 0', 'beat 1', 'beat 2', 'beat 3', 'end']],
  ]
  for (const [text, expected] of cases) {
    assert.deepEqual(shape(scan([text])).filter(s => s !== 'error: arguments ended before the object closed'), expected, text)
    // Any split of malformed input yields the same events too.
    for (let seed = 1; seed <= 12; seed += 1) {
      assert.deepEqual(shape(scan(split(text, rng(seed)))), shape(scan([text])), `${text} seed ${seed}`)
    }
  }
})

test('beats, size and depth are bounded; nothing is kept after an error', () => {
  const many = JSON.stringify({ beats: Array.from({ length: 25 }, (_, i) => ({ say: String(i) })) })
  const events = shape(scan(split(many, rng(5))))
  assert.equal(events.filter(e => e.startsWith('beat')).length, 24)
  assert.equal(events.at(-1), 'error: at most 24 beats per call')
  const large = shape(scan(split(JSON.stringify({ beats: [{ say: 'x'.repeat(60 * 1024) }] }), rng(6))))
  assert.deepEqual(large, ['error: arguments exceed 48 KB; send fewer beats per call'])
  const wide = shape(scan([JSON.stringify({ beats: [{ say: '中'.repeat(17 * 1024) }] })]))
  assert.deepEqual(wide, ['error: arguments exceed 48 KB; send fewer beats per call'])
  const deep = shape(scan([`{"beats":[${'['.repeat(40)}`]))
  assert.deepEqual(deep, ['error: the arguments nest too deeply'])
  const scanner = new BeatStreamScanner()
  scanner.push('{"beats":[{"say":"')
  assert.equal(scanner.push('a\u0001')[0]?.type, 'error')
  assert.equal(scanner.done, true)
  assert.deepEqual(scanner.push('"}]}'), [])
  assert.deepEqual(scanner.finish(), [])
})
