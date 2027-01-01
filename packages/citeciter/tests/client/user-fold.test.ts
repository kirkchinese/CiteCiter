import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createFoldMemory, FOLD_LINES, userText, visualLines } from '../../src/client/entry/user-fold-lines.ts'

const dsh = (path: string) => readFileSync(new URL(`../../node_modules/@deepseek-ai/${path}`, import.meta.url), 'utf8')
const lines = (count: number, line = '第 1 行：这是一段很长的提示词。') => Array.from({ length: count }, () => line).join('\n')

test('the owner\'s 40-line prompt folds, a short question does not', () => {
  assert.equal(visualLines(lines(40)), 40)
  assert.ok(visualLines(lines(40)) > FOLD_LINES)
  assert.ok(visualLines('这个公式里的 λ 是什么意思？') <= FOLD_LINES)
  assert.ok(visualLines(lines(FOLD_LINES)) <= FOLD_LINES)
})

test('one long paragraph without line breaks counts its wrapped lines in the widest bubble', () => {
  // 36 CJK characters fill one line of the widest bubble.
  assert.equal(visualLines('字'.repeat(36)), 1)
  assert.equal(visualLines('字'.repeat(37)), 2)
  assert.equal(visualLines('a'.repeat(72 * 13)), 13)
  assert.ok(visualLines('字'.repeat(36 * 13)) > FOLD_LINES)
})

test('a quote counts as one line, as DSH shows a sent quote, and the prompt after it still counts', () => {
  const quote = Array.from({ length: 30 }, (_, i) => `> 引文第 ${i + 1} 行`).join('\n')
  assert.equal(visualLines(quote), 1)
  assert.equal(visualLines(`${quote}\n\n${lines(20)}`), 21)
  assert.ok(visualLines(`${quote}\n\n${lines(12)}`) > FOLD_LINES)
  assert.ok(visualLines(`${quote}\n\n请解释这段话`) <= FOLD_LINES)
  // A `>` inside a line is ordinary text, and `\r\n` counts like `\n`.
  assert.equal(visualLines('a > b\r\nc'), 2)
})

test('the text of a user message is read from the Chat nodes by its message id', () => {
  const nodes = [
    { kind: 'assistant', data: { messageId: 'm1', content: [{ type: 'text', text: 'no' }] } },
    { kind: 'user', data: { messageId: 'm2', content: [{ type: 'text', text: 'a' }, { type: 'image', attachment: {} }, { type: 'text', text: 'b' }] } },
    null,
  ]
  assert.equal(userText(nodes, 'm2'), 'ab')
  assert.equal(userText(nodes, 'm1'), undefined)
  assert.equal(userText(nodes, 'missing'), undefined)
})

test('the page remembers lengths once and the messages opened by hand, nothing else', () => {
  const memory = createFoldMemory()
  let reads = 0
  const read = () => { reads++; return lines(40) }
  assert.equal(memory.long('s\nm', () => undefined), undefined)
  assert.equal(memory.long('s\nm', read), true)
  assert.equal(memory.long('s\nm', read), true)
  assert.equal(reads, 1)
  assert.equal(memory.opened('s\nm'), false)
  memory.setOpened('s\nm', true)
  assert.equal(memory.opened('s\nm'), true)
  memory.setOpened('s\nm', false)
  assert.equal(memory.opened('s\nm'), false)
})

test('both languages name the two states with DSH\'s words, and screen readers hear the state', () => {
  const source = readFileSync(new URL('../../src/client/entry/user-fold.tsx', import.meta.url), 'utf8')
  assert.match(source, /const en = \{ 'fold\.expand': 'Expand', 'fold\.collapse': 'Collapse' \}/u)
  assert.match(source, /const zh: typeof en = \{ 'fold\.expand': '展开', 'fold\.collapse': '收起' \}/u)
  assert.match(source, /aria-expanded=\{open\}/u)
})

test('the stylesheet folds through DSH markup the installed DSH still has', () => {
  const sheet = readFileSync(new URL('../../src/client/entry/user-fold.module.css', import.meta.url), 'utf8')
  assert.match(sheet, /\[data-chat-flow-kind='user'\]:has\(\[data-citeciter-fold='folded'\]\) \[data-message-bubble\]/u)
  // The Chat row carries the node kind, and holds both the bubble and the user action list.
  assert.match(dsh('dsh-client-ui-chat/src/client/chat/ChatNodeSeat.tsx'), /data-chat-flow-kind=\{routedNode\.kind\}/u)
  assert.match(dsh('dsh-client-ui-chat/src/client/chat/UserContent.tsx'), /<UserMessageBubble data-message-bubble=""/u)
  const item = dsh('dsh-client-ui-chat/src/client/chat/MessageItem.tsx')
  assert.match(item, /renderSlot\('conversation\.chat\.user-actions'/u)
  assert.match(item, /extraActions=\{userActions\}/u)
  // The fold height assumes DSH's bubble: 22px lines and 10px padding.
  const bubble = dsh('dsh-client-ui-primitives/src/client/UserMessageBubble.module.css')
  assert.match(bubble, /line-height: calc\(22px \+ var\(--dsh-content-font-delta, 0px\)\)/u)
  assert.match(bubble, /padding: 10px 16px/u)
})

test('the fold lives in its own chunk and only inside Topics', () => {
  const source = readFileSync(new URL('../../src/client/index.tsx', import.meta.url), 'utf8')
  assert.match(source, /lazy\(\(\) => import\('\.\/entry\/user-fold\.tsx'\)\)/u)
  assert.doesNotMatch(source, /import \{[^}]*\} from '\.\/entry\/user-fold(?:-lines)?\.tsx?'/u)
  assert.match(source, /topic \? <Suspense fallback=\{null\}><UserFold/u)
})
