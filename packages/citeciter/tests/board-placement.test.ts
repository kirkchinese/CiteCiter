import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitChoices } from '../src/client/board/choices.ts'
import { READABLE_BOARD_WIDTH, readableFloatRect } from '../src/client/board/board-placement.ts'
import { readingTime, sceneNames, sceneTitle } from '../src/client/board/board-model.ts'

test('an implicit scene leaves the tab free to fall back to the Topic title and uses a localized outline name', () => {
  for (const title of [undefined, '', '  ', 'Lecture']) {
    assert.equal(sceneTitle(title) ?? 'Topic title', 'Topic title')
    for (const base of ['板书', 'Board']) assert.deepEqual(sceneNames([{ title }], base), [base])
  }
  assert.equal(sceneTitle('Lecture notes'), 'Lecture notes')
})

test('only multiple unnamed scenes need numbering in outlines and moment quotes', () => {
  const scenes = [{ title: 'Lecture' }, { title: '例题' }, {}]
  assert.deepEqual(sceneNames(scenes, '板书'), ['板书 1', '例题', '板书 2'])
  assert.deepEqual(sceneNames(scenes, 'Board'), ['Board 1', '例题', 'Board 2'])
  assert.deepEqual(sceneNames(scenes.slice(0, 2), 'Board'), ['Board', '例题'])
})

/** A row as the browser lays it out: 28-px lines, 6-px gaps, and equal columns of at least 288 px. */
function choiceRow(width: number, texts: readonly number[]) {
  const layout = (columns: boolean): number[][] => {
    if (!columns) {
      let x = 0, top = 0, height = 0
      return texts.map((text) => {
        const w = Math.min(width, text), h = 28 * Math.ceil(text / width)
        if (x > 0 && x + w > width) { top += height + 6; x = 0; height = 0 }
        x += w + 6; height = Math.max(height, h)
        return [top, h]
      })
    }
    const count = width >= 582 ? 2 : 1, column = (width - 6 * (count - 1)) / count
    let top = 0
    return texts.map((_, i) => {
      const line = texts.slice(i - i % count, i - i % count + count), h = 28 * Math.max(...line.map(text => Math.ceil(text / column)))
      const at = [top, h]
      if (i % count === count - 1) top += h + 6
      return at
    })
  }
  const dataset: Record<string, string | undefined> = {}
  const boxes = () => layout('columns' in dataset)
  const row = {
    dataset,
    get offsetHeight() { return Math.max(...boxes().map(([top, h]) => top! + h!)) },
    get children() { return boxes().map(([offsetTop, offsetHeight]) => ({ offsetTop, offsetHeight })) },
  }
  return { row, columns: () => 'columns' in dataset }
}

test('choices of more than one row share equal columns when those are no taller, at the width the card has', () => {
  const fits = (width: number, texts: readonly number[]): [boolean, number] => {
    const { row, columns } = choiceRow(width, texts)
    fitChoices(row)
    fitChoices(row)
    return [columns(), row.offsetHeight]
  }
  assert.deepEqual(fits(623, [60, 60, 90, 80]), [false, 28], 'short answers stay in one row')
  assert.deepEqual(fits(623, [290, 300, 305, 280]), [true, 62], 'four that are a little too wide to share a row: two rows, not four')
  assert.deepEqual(fits(1100, [290, 300, 305, 180]), [false, 28], 'the same in a wide card fit one row')
  assert.deepEqual(fits(623, [500, 480]), [true, 56], 'two sentences side by side on two lines are lower than one below the other')
  assert.deepEqual(fits(334, [290, 300, 305, 280]), [true, 130], 'one column in a docked sidebar')
  assert.deepEqual(fits(623, [80, 90, 900]), [false, 90], 'never the taller of the two')
})

test('an explanation stays long enough to be read, never less than five seconds', () => {
  assert.equal(readingTime('答对了。'), 5000)
  const chinese = readingTime('因'.repeat(60)), english = readingTime('because '.repeat(60))
  // A person reads about 300 Chinese characters or 240 English words a minute.
  assert.ok(chinese >= 12_000 && chinese < 20_000, String(chinese))
  assert.ok(english >= 15_000 && english < 60_000, String(english))
})

test('a floating board is readable, 16:9 and inside the window', () => {
  for (const viewport of [{ width: 1680, height: 1050 }, { width: 1280, height: 720 }, { width: 900, height: 600 }, { width: 2560, height: 1440 }]) {
    for (const column of [undefined, viewport.width * 0.55]) {
      const rect = readableFloatRect(viewport, column)
      assert.ok(rect.x >= 0 && rect.x + rect.width <= viewport.width, `inside horizontally ${JSON.stringify({ viewport, rect })}`)
      assert.ok(rect.y >= 0 && rect.y + rect.height <= viewport.height, `inside vertically ${JSON.stringify({ viewport, rect })}`)
      if (viewport.width >= 1000 && viewport.height >= 700) assert.ok(rect.width >= READABLE_BOARD_WIDTH, `readable ${JSON.stringify({ viewport, rect })}`)
    }
  }
  // Beside a 740-px column in a 1680-px window: left of the column, without covering it.
  const beside = readableFloatRect({ width: 1680, height: 1050 }, 940)
  assert.ok(beside.x + beside.width <= 940, JSON.stringify(beside))
  assert.ok(beside.width >= 860, JSON.stringify(beside))
  // The canvas inside keeps 16:9: a short window narrows the panel.
  const short = readableFloatRect({ width: 1680, height: 620 })
  assert.ok(short.width < 1008, JSON.stringify(short))
  // A code lecture has more lines around the canvas; they get room of their own where the window has it.
  const plain = readableFloatRect({ width: 1440, height: 900 }, 790), code = readableFloatRect({ width: 1440, height: 900 }, 790, true)
  assert.equal(code.width, plain.width); assert.ok(code.height - plain.height >= 200 && code.y + code.height <= 900, JSON.stringify(code))
})
