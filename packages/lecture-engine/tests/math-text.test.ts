/** Characters the math font lacks (Chinese in \text{} and elsewhere): face, true width, own baseline, both renderers. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { math, run } from './helpers.ts'
import { sceneModel } from '../src/engine/state.ts'
import { timeScene } from '../src/engine/timeline.ts'
import { frameAt } from '../src/engine/frame.ts'
import { displayList } from '../src/engine/display.ts'
import { FONT_FAMILIES, glyphText, toSvg } from '../src/render-svg/index.ts'
import { typeset } from '../src/text/typeset.ts'
import { textMathProvider } from '../src/math/provider.ts'
import type { GlyphRun } from '../src/engine/model.ts'

/** MathJax writes positions to a tenth of a unit (1e-4 em). */
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 5e-4, `${what}: ${a} ≠ ${b}`)
const texts = (tex: string) => math.layout(tex, true).glyphs.filter(g => g.text !== undefined)

test('Chinese in \\text is written in the hand face, 1 em each, filling exactly the room MathJax leaves', () => {
  const layout = math.layout('P(\\text{你最快})=\\frac{1}{N}', true)
  const cjk = layout.glyphs.filter(g => g.text !== undefined)
  assert.deepEqual(cjk.map(g => g.ch), ['你', '最', '快'])
  for (const g of cjk) {
    assert.equal(g.text!.font, 'hand')
    near(g.text!.size, 1, `${g.ch} size`)
    near(g.box[2], 1, `${g.ch} width`)
    near(g.text!.y, 0, `${g.ch} baseline`)
  }
  cjk.slice(1).forEach((g, i) => near(g.box[0], cjk[i]!.box[0] + cjk[i]!.box[2], `${g.ch} follows`))
  // The cells end where MathJax put the closing bracket: no hole, no overlap.
  near(math.layout('P(\\text{你最快})', true).width - math.layout('P()', true).width, 3, 'room for three characters')
})

test('mixed text keeps Latin in the math font and its spaces; other missing characters keep the print face', () => {
  const mixed = math.layout('\\text{共 3 次}', true)
  assert.deepEqual(mixed.glyphs.filter(g => g.text).map(g => [g.ch, g.box[0], g.box[2]]), [['共', 0, 1], ['次', 2, 1]])
  assert.ok(mixed.glyphs.some(g => g.ch === '3' && g.d !== undefined))
  near(mixed.width, 3, 'width')
  assert.equal(texts('\\text{Latin text}').length, 0)
  const [e] = texts('\\text{é}')
  assert.equal(e!.text!.font, 'print')
  near(math.layout('\\text{é}', true).width, e!.box[2], 'room for é')
  assert.equal(texts('\\textbf{注意}')[0]!.text!.bold, true)
})

test('Chinese in scripts, fractions, \\mathrm, bare math and array cells sits on its own baseline at its own size', () => {
  const [sub] = texts('x_{\\text{你}}')
  assert.ok(Math.abs(sub!.text!.size - 0.707) < 1e-3, 'script size')
  near(sub!.box[2], sub!.text!.size, 'script width')
  assert.ok(sub!.text!.y > 0.1, 'below the baseline')
  near(math.layout('x_{\\text{你你}}', true).width - math.layout('x_{\\text{你}}', true).width, sub!.box[2], 'room for a script character')
  const [num, , den] = texts('\\frac{\\text{路程}}{\\text{时间}}')
  assert.ok(num!.text!.y < -0.3 && den!.text!.y > 0.3, 'numerator above, denominator below')
  for (const tex of ['\\mathrm{速度}', '你+1', 'y_{慢}', '\\begin{array}{c|c}\\text{甲方}&\\text{乙方}\\\\1&2\\end{array}']) {
    const found = texts(tex)
    assert.ok(found.length > 0, tex)
    for (const g of found) assert.equal(g.text!.font, 'hand', tex)
  }
})

test('inline formulas in text and table cells carry the face, size and baseline of their Chinese', () => {
  const set = typeset('均值 $\\bar{x}_{\\text{新}}=\\frac{\\text{总和}}{n}$', { font: 'hand', size: 40, maxWidth: Infinity, align: 'start', color: 'chalk', math })
  const formula = set.runs.find(r => r.font === 'math')!
  const glyph = (ch: string) => formula.glyphs.find(g => g.ch === ch)!
  assert.equal(glyph('新').text!.font, 'hand')
  assert.ok(glyph('新').text!.size < 40 && glyph('新').text!.dy > 0, 'script below at its size')
  assert.ok(glyph('总').text!.dy < 0, 'numerator above the baseline')
  near(glyph('总').w, glyph('总').text!.size, 'cell is the true width')
})

test('both renderers write formula text in its face, at its size, on its baseline', () => {
  const { state } = run([{ scene: { title: 'Speed', layout: 'full' }, beats: [{ do: [{ op: 'write', el: { id: 'f', math: 'v=\\frac{\\text{路程}}{\\text{时间}}' }, speed: 'instant' }] }] }])
  const timed = timeScene(sceneModel(state.scenes[0]!))
  const list = displayList(timed, frameAt(timed, timed.duration))
  const runs = list.elements.flatMap(el => el.ops.flatMap(op => op.op === 'glyphs' ? [op.run] : [])) as GlyphRun[]
  const formula = runs.find(r => r.font === 'math')!
  const lu = formula.glyphs.find(g => g.ch === '路')!
  const at = glyphText(formula, lu)
  assert.equal(at.family, FONT_FAMILIES.hand)
  near(at.size, lu.text!.size, 'size')
  near(at.y, formula.y + lu.text!.dy, 'baseline')
  assert.ok(at.y < formula.y - 0.3 * formula.size, 'numerator above the formula baseline')
  const svg = toSvg(list)
  const written = [...svg.matchAll(/<text x="[^"]*" y="([^"]*)" font-family="([^"]*)" font-size="([^"]*)"[^>]*>路<\/text>/gu)]
  assert.equal(written.length, 1)
  assert.equal(written[0]![2], FONT_FAMILIES.hand.replace(/"/gu, '&quot;'))
})

test('the text fallback writes wide characters in the hand face at their width', () => {
  const layout = textMathProvider.layout('\\text{你}x', true)
  assert.deepEqual(layout.glyphs.map(g => [g.ch, g.box[2], g.text!.font]), [['你', 1, 'hand'], ['x', 0.6, 'print']])
})
