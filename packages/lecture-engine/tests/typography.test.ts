/** Scenes from engine 0.8: punctuation keeps to its word across lines, symbols take their width, formulas lose their own $…$. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall } from '../src/engine/call.ts'
import { EMPTY_LECTURE } from '../src/engine/state.ts'
import { bareTex } from '../src/engine/accept.ts'
import { eraOf } from '../src/engine/era.ts'
import { typeset } from '../src/text/typeset.ts'
import { advance } from '../src/text/metrics.ts'
import { textMathProvider } from '../src/math/provider.ts'
import type { GlyphRun } from '../src/engine/model.ts'
import { options } from './helpers.ts'

const START = /^[，。、；：！？）」』】》〉”’,.;:!?)\]}%…]/u
const END = /[（「『【《〈“‘([{]$/u
const linesOf = (runs: readonly GlyphRun[]) => {
  const rows = new Map<number, string>()
  for (const r of [...runs].sort((a, b) => a.y - b.y || a.x - b.x)) rows.set(Math.round(r.y), (rows.get(Math.round(r.y)) ?? '') + r.glyphs.map(g => g.ch).join(''))
  return [...rows.values()].map(l => l.trim())
}
/**
 * Widths at which a line starts with closing or ends with opening punctuation. From 250 at size 50 every word with
 * its punctuation fits a line; narrower, a group wider than the line breaks inside as its letters would.
 */
const badWidths = (text: string, strict: boolean) => {
  const bad: number[] = []
  for (let width = 250; width <= 700; width += 5) {
    const lines = linesOf(typeset(text, { font: 'hand', size: 50, maxWidth: width, align: 'start', color: 'chalk', math: textMathProvider, ...(strict ? { strict } : {}) }).runs)
    if (lines.slice(1).some(l => START.test(l)) || lines.slice(0, -1).some(l => END.test(l))) bad.push(width)
  }
  return bad
}

test('closing punctuation stays with a number or word before it, opening punctuation with what follows, also across bold', () => {
  for (const text of ['税多 2,310.10；速算扣除数补不回来', '我们把它叫（挑战者）的游戏', '他说「随便」。以后再说', '一二三四五（六七八九十）', '先看（**重点**）。然后呢', 'ε-δ）；下一步', '**加粗**，普通的字接着写', '你好吗（ hello ）然后呢我们继续']) {
    assert.deepEqual(badWidths(text, true), [], text)
  }
  // Scenes of earlier engines keep their lines: the old rule broke there.
  assert.ok(badWidths('税多 2,310.10；速算扣除数补不回来', false).length > 0)
  assert.ok(badWidths('我们把它叫（挑战者）的游戏', false).length > 0)
  assert.equal(eraOf('lecture-engine@0.7.0').typography, false)
  assert.equal(eraOf(undefined).typography, true)
})

test('symbols the hand face lacks take the width they are drawn with', () => {
  const width = (text: string, strict: boolean) => typeset(text, { font: 'hand', size: 100, maxWidth: Infinity, align: 'start', color: 'chalk', math: textMathProvider, ...(strict ? { strict } : {}) }).width
  assert.equal(advance('→', 'hand'), 0.6)
  assert.equal(advance('→', 'hand', true), 1)
  assert.ok(Math.abs(width('x→1', true) - (advance('x', 'hand') + 1 + advance('1', 'hand')) * 100) < 0.01)
  assert.ok(width('x→1', false) < width('x→1', true))
  // Letters that fit their cell keep it.
  assert.equal(advance('α', 'hand', true), advance('α', 'hand'))
  // Bold keeps the outline on top of the measured width.
  const bold = typeset('**→**', { font: 'hand', size: 100, maxWidth: Infinity, align: 'start', color: 'chalk', math: textMathProvider, strict: true })
  assert.ok(Math.abs(bold.width - 104) < 0.01, `${bold.width}`)
})

test('a formula written with its own delimiters is drawn without them', () => {
  for (const [given, tex] of [['$Q_H = Q_C + W$', 'Q_H = Q_C + W'], ['$$x^2$$', 'x^2'], ['\\(a+b\\)', 'a+b'], ['\\[\\frac{1}{2}\\]', '\\frac{1}{2}'], [' $x$ ', 'x'], ['$a$ = $b$', '$a$ = $b$'], ['x', 'x'], ['$', '$'], ['$5\\$$', '5\\$'], ['$5\\$', '$5\\$'], ['$ $', '$ $'], [' $\\text{速度 $x$}$ ', '\\text{速度 $x$}']] as const) {
    assert.equal(bareTex(given), tex, given)
  }
  const outcome = acceptCall(EMPTY_LECTURE, { scene: { title: 'T', layout: 'full' }, beats: [{ do: [{ op: 'write', id: 'f', math: '$Q_H = Q_C + W$' }] }] }, options)
  assert.equal(outcome.accepted, 1, outcome.rejection?.message)
  assert.deepEqual(outcome.warnings, [])
  const glyphs = outcome.state.scenes[0]!.live.get('f')!.model.inks.flatMap(i => i.t === 'glyphs' ? i.run.glyphs.map(g => g.ch) : [])
  assert.ok(!glyphs.includes('$'), glyphs.join(''))
})
