import assert from 'node:assert/strict'
import { test } from 'node:test'
import { READABLE_BOARD_WIDTH, readableFloatRect } from '../src/client/board/board-placement.ts'
import { longChoices, readingTime, sceneNames, sceneTitle } from '../src/client/board/board-model.ts'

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

test('sentences to choose from get equal columns; words, numbers and short phrases keep their own width', () => {
  assert.equal(longChoices(['2', '4', '6', '8']), false)
  assert.equal(longChoices(['δ 取 0.005：ε 换了，δ 可以跟着换', '找不到这样的 δ，所以极限不是 6']), false)
  assert.equal(longChoices(['δ = 0.005: ε changed, so δ can change too', 'δ must equal ε, so take 0.01']), false)
  assert.equal(longChoices(['做得到', '每来一个 ε，都能重新找一个 δ 作为回应；找得到就算过关，δ 可以一起变']), true)
  assert.equal(longChoices(['Every ε gets a δ of its own, which may shrink together with it']), true)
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
