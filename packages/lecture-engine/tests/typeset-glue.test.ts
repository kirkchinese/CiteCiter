import assert from 'node:assert/strict'
import { test } from 'node:test'
import { typeset, type TypesetOptions } from '../src/text/typeset.ts'
import { math } from './helpers.ts'

const options: TypesetOptions = { font: 'hand', size: 40, maxWidth: Infinity, align: 'start', color: 'chalk', math }
/** Text of each laid-out line, with `F` for a formula. */
function lines(source: string, maxWidth: number): string[] {
  const rows = new Map<number, string>()
  for (const run of typeset(source, { ...options, maxWidth }).runs) {
    const text = run.font === 'math' ? 'F' : run.glyphs.map(glyph => glyph.ch).join('')
    rows.set(run.y, (rows.get(run.y) ?? '') + text)
  }
  return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, text]) => text)
}

test('punctuation touching a formula never starts or ends a line alone', () => {
  const fits = typeset('相关为 $.22^{**}$', options).width
  const closing = lines('相关为 $.22^{**}$；对角线', fits + 1)
  assert.equal(closing[0], '相关为')
  assert.match(closing[1]!, /^F；/u)
  const open = typeset('这一行前面的结果（', options).width
  assert.deepEqual(lines('这一行前面的结果（$p<.01$）', open + 1), ['这一行前面的结果', '（F）'])
})
