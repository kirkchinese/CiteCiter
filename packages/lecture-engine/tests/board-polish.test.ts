/** Bold that stays readable, highlights that cover what they mark, and writing kept off the board's frame. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptCall } from '../src/engine/call.ts'
import { EMPTY_LECTURE, type LiveElement } from '../src/engine/state.ts'
import type { GlyphRun } from '../src/engine/model.ts'
import type { LectureCallMeta, Rect } from '../src/protocol/types.ts'
import { inkBounds } from '../src/engine/build-graphics.ts'
import { advance } from '../src/text/metrics.ts'
import { typeset } from '../src/text/typeset.ts'
import { unescapeText } from '../src/math/mathjax.ts'
import { flatten, parsePath } from '../src/util/path.ts'
import { beatFrames, math, options } from './helpers.ts'

function made(actions: readonly object[], more: readonly object[] = []) {
  const beats = [{ do: actions }, ...(more.length > 0 ? [{ do: more }] : [])]
  const outcome = acceptCall(EMPTY_LECTURE, { scene: { title: 'Polish', layout: 'full' }, beats }, options)
  assert.equal(outcome.accepted, beats.length, outcome.rejection?.message)
  const live = outcome.state.scenes[0]!.live
  return { outcome, live, el: (id: string) => live.get(id)! }
}

/** Board bounds of an element's ink of one type. */
function bounds(el: LiveElement, type: 'fill' | 'stroke' | 'glyphs'): Rect {
  const b = inkBounds(el.model.inks.filter(i => i.t === type))!
  return [b[0] + el.box[0], b[1] + el.box[1], b[2], b[3]]
}

/** Board vertices of an element's first ink of one type. */
function vertices(el: LiveElement, type: 'fill' | 'stroke'): [number, number][] {
  const ink = el.model.inks.find(i => i.t === type)
  assert.ok(ink !== undefined && (ink.t === 'fill' || ink.t === 'stroke'))
  return parsePath(ink.d).flatMap(s => s[0] === 'Z' ? [] : [[s[s.length - 2] as number + el.box[0], s[s.length - 1] as number + el.box[1]] as [number, number]])
}

const close = (a: number, b: number, tolerance = 0.6) => Math.abs(a - b) <= tolerance

test('bold narrow glyphs are the plain face with a round outline, and layout makes room for it', () => {
  const plain = typeset('36000 档', { font: 'hand', size: 38, maxWidth: Infinity, align: 'start', color: 'chalk', math })
  const bold = typeset('**36000 档**', { font: 'hand', size: 38, maxWidth: Infinity, align: 'start', color: 'chalk', math })
  const glyphs = (runs: readonly GlyphRun[]) => runs.flatMap(r => r.glyphs)
  const [p, b] = [glyphs(plain.runs), glyphs(bold.runs)]
  for (let i = 0; i < 5; i += 1) assert.ok(close(b[i]!.w, p[i]!.w + 0.04 * 38, 0.01), `digit ${i}: ${b[i]!.w} vs ${p[i]!.w}`)
  assert.ok(close(b[6]!.w, 38 * 1.03, 0.01), 'a CJK character keeps 3 % more advance')
  assert.ok(close(p[0]!.w, advance('3', 'hand') * 38, 0.01))

  const { outcome } = made([{ op: 'write', el: { id: 'b', text: '到手 **34920** 元，**税**', cells: 'B2:H2' } }])
  const svg = [...beatFrames(outcome.state).values()].at(-1)!
  // Narrow glyphs: plain face, outline 0.04 em; CJK: the bold face and a light outline. No bold face on the whole run.
  assert.match(svg, /fill="#f2ead8" stroke="#f2ead8" stroke-width="1\.52" stroke-linejoin="round">34920<\/text>/u)
  assert.match(svg, /font-weight="bold" stroke="#f2ead8" stroke-width="0\.46" stroke-linejoin="round">税<\/text>/u)
  assert.doesNotMatch(svg, /text-anchor="middle" font-weight="bold"/u)
})

test('a lecture pinned by an older engine keeps the narrower bold of its boxes', () => {
  const text = '多拿 1 元 → 税多 **2310.1** 元 → 到手少 **2309.1** 元'
  const args = { scene: { title: 'Pin', layout: 'full' }, beats: [{ do: [{ op: 'write', el: { id: 'w', text, cells: 'B3:J3' } }] }] }
  const fresh = acceptCall(EMPTY_LECTURE, args, options)
  const meta = JSON.parse(JSON.stringify(fresh.meta)) as LectureCallMeta
  // What engine 0.4 pinned: the box its 3 % wider bold needed, narrower than this engine's bold.
  const legacy = typeset(text, { font: 'hand', size: 38, maxWidth: Infinity, align: 'start', color: 'chalk', math, legacyBold: true })
  const pin: Rect = [108, 208, Math.ceil(legacy.width + 1), 52]
  assert.ok(fresh.state.scenes[0]!.live.get('w')!.box[2] > pin[2] + 8, 'this engine needs a wider box')
  const old = acceptCall(EMPTY_LECTURE, args, options, { ...meta, engine: 'lecture-engine@0.4.0', beats: meta.beats.map(b => ({ ...b, boxes: { ...b.boxes, w: pin } })) })
  const el = old.state.scenes[0]!.live.get('w')!
  assert.deepEqual(el.box, pin)
  const runs = el.model.inks.flatMap(i => i.t === 'glyphs' ? [i.run] : [])
  assert.equal(new Set(runs.map(r => r.y)).size, 1, 'still one line')
  assert.ok(runs.every(r => r.size === 38), 'not shrunk to fit')
})

test('a highlight covers a shape, a table, a cell and an image exactly, and text as before', () => {
  const { el, live } = made([
    { op: 'draw', el: { id: 'door', shape: 'rect', cells: 'B2:C5' } },
    { op: 'draw', el: { id: 'ring', shape: 'circle', cells: 'E2:G4' } },
    { op: 'draw', el: { id: 'tri', shape: 'polygon', points: [[900, 200], [1200, 200], [1050, 420]] } },
    { op: 'draw', el: { id: 'ln', shape: 'line', points: [[300, 700], [700, 640]] } },
    { op: 'write', el: { id: 'tb', table: [['a', 'b'], ['1', '2']], header: true, cells: 'J6:N8' } },
    { op: 'write', el: { id: 'w', text: '一句话', cells: 'B8:F8' } },
  ], [
    { op: 'mark', id: 'h1', target: 'door', as: 'highlight' },
    { op: 'mark', id: 'h2', target: 'ring', as: 'highlight' },
    { op: 'mark', id: 'h3', target: 'tri', as: 'highlight' },
    { op: 'mark', id: 'h4', target: 'ln', as: 'highlight' },
    { op: 'mark', id: 'h5', target: 'tb', as: 'highlight' },
    { op: 'mark', id: 'h6', target: 'tb#r2c2', as: 'highlight' },
    { op: 'mark', id: 'h7', target: 'w', as: 'highlight' },
  ])
  // A rect: inside its outline, exactly (the outline is drawn just inside the element's box).
  const door = el('door').box
  const fill = bounds(live.get('h1')!, 'fill')
  const sw = 5
  assert.deepEqual(fill.map(v => Math.round(v * 10) / 10), [door[0] + sw, door[1] + sw, door[2] - 2 * sw, door[3] - 2 * sw])
  // A circle and a polygon: every filled point inside the outline.
  const ring = bounds(el('ring'), 'stroke')
  const [cx, cy, r] = [ring[0] + ring[2] / 2, ring[1] + ring[3] / 2, (ring[2] - sw) / 2]
  for (const [x, y] of vertices(live.get('h2')!, 'fill')) assert.ok(Math.hypot(x - cx, y - cy) <= r - sw / 2 + 0.6, `(${x}, ${y}) inside the circle`)
  const tri = bounds(live.get('h3')!, 'fill')
  assert.ok(tri[0] > 900 && tri[1] > 200 && tri[0] + tri[2] < 1200 && tri[1] + tri[3] < 420, `triangle fill ${tri}`)
  // A line: a band along it.
  const band = live.get('h4')!.model.inks[0]!
  assert.ok(band.t === 'stroke' && band.width === 22 && band.alpha !== undefined && band.alpha < 0.5)
  assert.deepEqual(vertices(live.get('h4')!, 'stroke').map(p => p.map(Math.round)), [[300, 700], [700, 640]])
  // A table inside its border; a cell between its grid lines.
  const table = el('tb')
  const border = bounds(live.get('h5')!, 'fill')
  assert.ok(close(border[0], table.box[0] + 1.5) && close(border[1], table.box[1] + 1.5), `table fill ${border} in ${table.box}`)
  const cell = table.model.parts['r2c2']!
  const cellFill = bounds(live.get('h6')!, 'fill')
  assert.deepEqual(cellFill.map(v => Math.round(v * 10) / 10), [table.box[0] + cell[0] + 1, table.box[1] + cell[1] + 1, cell[2] - 2, cell[3] - 2].map(v => Math.round(v * 10) / 10))
  // Text keeps its band behind the letters.
  const text = el('w').box
  const textBand = bounds(live.get('h7')!, 'fill')
  assert.ok(close(textBand[0], text[0] - 4) && close(textBand[1], text[1] + text[3] * 0.08) && close(textBand[3], text[3] * 0.88), `text band ${textBand}`)
})

test('writing in cells keeps off the frame where its cells leave room, and nothing wraps or shrinks for it', () => {
  const long = '复'.repeat(41)
  const { el, outcome } = made([
    { op: 'write', el: { id: 'left', text: 'A 列的字', cells: 'A3:H3' } },
    { op: 'write', el: { id: 'right', text: 'P 列靠右', cells: 'I3:P3', align: 'end' } },
    { op: 'write', el: { id: 'top', text: '第一行', cells: 'B1:H1' } },
    { op: 'write', el: { id: 'big', text: '大标题', cells: 'I1:P1', size: 'l' } },
    { op: 'write', el: { id: 'wide', text: long, cells: 'A5:P5' } },
    { op: 'draw', el: { id: 'ax', axes: { x: { range: [0, 1] }, y: { range: [0, 1] } }, cells: 'A6:H9' } },
  ])
  assert.equal(el('left').box[0], 40)
  assert.ok(close(el('right').box[0] + el('right').box[2], 1560, 1), `${el('right').box}`)
  assert.equal(el('top').box[1], 40)
  // A large title is taller than the margin leaves of its row: it takes what it can and keeps its cells.
  assert.ok(el('big').box[1] > 16 && el('big').box[1] < 40 && el('big').box[1] + el('big').box[3] <= 92.5, `${el('big').box}`)
  // As wide as its cells: inside the margin it would need a second line, so it keeps one line and its size.
  const wide = el('wide')
  assert.equal(new Set(wide.model.inks.flatMap(i => i.t === 'glyphs' ? [i.run.y] : [])).size, 1)
  assert.ok(wide.box[0] > 16 && wide.box[0] + wide.box[2] <= 1584, `${wide.box}`)
  // Graphics simply get narrower.
  assert.equal(el('ax').box[0], 40)
  assert.ok(el('ax').box[0] + el('ax').box[2] <= 792 && el('ax').box[1] + el('ax').box[3] <= 860, `${el('ax').box}`)
  assert.ok(!outcome.warnings.some(w => /moved inside the board|taller than/u.test(w)), outcome.warnings.join('; '))

  const regions = acceptCall(EMPTY_LECTURE, { scene: { title: 'R', layout: 'full', regions: [{ id: 'graph', cells: 'A2:H9' }] }, beats: [{ do: [{ op: 'write', el: { id: 'f', text: '流式文字', in: 'graph' } }] }] }, options)
  assert.deepEqual(regions.state.scenes[0]!.live.get('f')!.box.slice(0, 2), [40, 108])
})

test('escapes in text inside a formula come out as the plain character', () => {
  assert.equal(unescapeText('\\frac{72}{\\text{年化利率\\%}}'), '\\frac{72}{\\text{年化利率%}}')
  assert.equal(unescapeText('\\textbf{A \\& B \\#1 a\\_b c\\ d}'), '\\textbf{A & B #1 a_b c d}')
  assert.equal(unescapeText('\\mbox{\\$5 \\{x\\}}'), '\\mbox{\\(\\$\\)5 \\(\\{\\)x\\(\\}\\)}')
  // Math inside the text, and math outside any text, keep their escapes.
  assert.equal(unescapeText('50\\% + \\text{if $x\\%$ or \\(y\\%\\)}'), '50\\% + \\text{if $x\\%$ or \\(y\\%\\)}')
  const layout = math.layout('\\frac{72}{\\text{年化利率\\%}}', true)
  const text = layout.glyphs.map(g => g.ch).join('')
  assert.ok(text.includes('%') && !text.includes('\\'), text)
  assert.equal(math.layout('\\text{\\$5 \\{x\\}}', false).glyphs.map(g => g.ch).join(''), '$5{x}')
})

/** Nonzero winding number of a closed path around a point. */
function winding(d: string, [px, py]: readonly [number, number]): number {
  let w = 0
  for (const line of flatten(parsePath(d)).lines) {
    const n = line.xs.length
    for (let i = 0; i < n; i += 1) {
      const [x0, y0, x1, y1] = [line.xs[i]!, line.ys[i]!, line.xs[(i + 1) % n]!, line.ys[(i + 1) % n]!]
      const side = (x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)
      if (y0 <= py && y1 > py && side > 0) w += 1
      else if (y0 > py && y1 <= py && side < 0) w -= 1
    }
  }
  return w
}

test('frames, strikes, rules and backgrounds of a formula never hide what they frame', () => {
  const family = [
    '\\boxed{x}', '\\boxed{\\text{甲}}', '\\fbox{x}', '\\bbox[border:2px solid red]{x}', '\\bbox[yellow,5px]{x}', '\\enclose{circle}{x}',
    '\\enclose{box}{x}', '\\enclose{roundedbox}{x}', '\\enclose{updiagonalstrike}{x}', '\\cancel{x}', '\\bcancel{x}', '\\xcancel{x}',
    '\\colorbox{yellow}{x}', '\\underline{x}', '\\overline{x}', '\\overbrace{x}^{中文}', '\\begin{array}{c|c} x & b \\\\ \\hline c & d \\end{array}',
  ]
  for (const source of family) {
    const glyphs = math.layout(source, true).glyphs
    // The framed letter: an italic x in the math font, or 甲 written as text.
    const content = glyphs.findIndex(g => /\p{L}/u.test(g.ch))
    assert.ok(content >= 0, source)
    const box = glyphs[content]!.box
    const middle = [box[0] + box[2] / 2, box[1] + box[3] / 2] as const
    glyphs.forEach((g, i) => {
      if (i === content || g.d === undefined) return
      if (g.alpha !== undefined) { assert.ok(g.alpha <= 0.5 && i < content, `${source}: a background lies dim behind its content`); return }
      // Strikes are meant to cross their content; anything else must leave its middle free.
      if (/cancel|strike/u.test(source)) return
      assert.equal(winding(g.d, middle), 0, `${source}: glyph ${i} (${g.ch || 'rule'}) covers its content`)
    })
    if (/boxed|fbox|enclose\{(circle|box|roundedbox)\}|bbox\[border/u.test(source)) assert.ok(glyphs.some((g, i) => i !== content && g.d !== undefined && g.box[0] < box[0] && g.box[1] < box[1] && g.box[0] + g.box[2] > box[0] + box[2]), `${source}: framed`)
  }
})

test('cells keep their margin only where the text stays as large and as long, and a dot is highlighted round', () => {
  const { el, live } = made([
    { op: 'write', el: { id: 'long', text: '**' + '学'.repeat(61) + '**', cells: 'A1:H1' } },
    { op: 'write', el: { id: 'five', text: '学学学学学', size: 50, cells: 'A3' } },
    { op: 'draw', el: { id: 'pt', shape: 'dot', pos: [800, 600] } },
    { op: 'mark', id: 'hp', target: 'pt', as: 'highlight' },
  ])
  const lines = (e: LiveElement) => new Set(e.model.inks.flatMap(i => i.t === 'glyphs' ? [i.run.y] : [])).size
  const sizes = (e: LiveElement) => new Set(e.model.inks.flatMap(i => i.t === 'glyphs' ? [i.run.size] : []))
  // Inside the margin these would need a smaller size or another line than their cells give them.
  assert.equal(lines(el('long')), 2)
  assert.ok(el('long').box[1] + el('long').box[3] <= 92.5, String(el('long').box))
  assert.equal(lines(el('five')), 2)
  assert.deepEqual([...sizes(el('five'))], [28])
  // A dot drawn by its position is highlighted by a disc around it, not a square.
  const disc = live.get('hp')!.model.inks[0]!
  assert.ok(disc.t === 'fill' && parsePath(disc.d).some(s => s[0] === 'C'), 'a round highlight')
})
