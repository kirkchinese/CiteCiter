import type { BeatSpec, CodeScene } from '@citeciter/lecture-engine'
import { NOTE_BYTES, reservedName, type NotesBegin } from '../../shared/notes.ts'

export interface NoteScene {
  readonly id: string
  readonly spec: { readonly title: string; readonly code?: Pick<CodeScene, 'kind' | 'n'> }
  readonly endMs: number
  readonly beats: readonly { readonly id: string; readonly spec: BeatSpec }[]
}

export interface NoteMessage {
  readonly role: 'user' | 'assistant'
  readonly text: string
  readonly citations?: ReadonlyMap<string, string>
}

export interface Note extends Pick<NotesBegin, 'language' | 'topicId'> {
  readonly date: string
  readonly title: string
  readonly source: string | undefined
  readonly scenes: readonly NoteScene[]
  readonly messages: readonly NoteMessage[]
  readonly answers: ReadonlyMap<string, { answer: string; correct?: boolean }>
  readonly paths: ReadonlyMap<string, string>
  readonly truncated: boolean
}

/** Leave room for the date, collision suffix and extension, including on byte-limited file systems. */
export function fileTitle(title: string): string {
  const clean = title.replace(/[\\/:*?"<>|#^\[\]\p{Cc}]/gu, ' ').replace(/\s+/gu, ' ').trim()
  let result = '', bytes = 0, count = 0
  for (const char of clean) {
    bytes += Buffer.byteLength(char)
    if (++count > 80 || bytes > 224) break
    result += char
  }
  result = result.replace(/[. ]+$/u, '')
  return reservedName(result) ? `_${[...result].slice(0, 79).join('')}` : result || 'Citer'
}

function inline(text: string, citations?: ReadonlyMap<string, string>): string {
  return text.replace(/!?\[([^\[\]\n]*)\]\(<?dsh(?:-resource)?:[^)\n]*\)/giu, '$1')
    .replace(/<?dsh(?:-resource)?:\/\/[^\s>]+>?/giu, '')
    .replace(/\[cite:C[\w-]{16}\] doc="D[\da-f]{8}" · ([^·\n]+) · (.+)/gu, '**$2 · $1**  ')
    .replace(/\[cite:(C[\w-]{16})\]/gu, (raw, id: string) => citations?.get(id) ?? raw)
    // A citation link keeps its words and gains the place, so the note reads without Citer.
    .replace(/\[([^\[\]\n]+)\]\(https:\/\/cite\.invalid\/(C[\w-]{16})\)/gu, (_raw, words: string, id: string) => {
      const place = citations?.get(id)
      return place && !place.endsWith(words) ? `${words} (${place})` : place ?? words
    })
    .replace(/`[^`\n]+`|\$[^$\n]+\$|<(?=[a-z!/?])/giu, token => token === '<' ? '&lt;' : token)
}

function line(text: string): string { return inline(text.replace(/\s+/gu, ' ').trim()) }

/** Keep Markdown and math, but contain each message below its own heading and close interrupted code. */
export function conversationText({ role, text, citations }: NoteMessage): string {
  const lines: string[] = []
  let fence = '', prefix = '', hidden = false
  for (const raw of text.replace(/\r\n?/gu, '\n').split('\n')) {
    const match = /^( {0,3}(?:>[ \t]{0,4})*)(`{3,}|~{3,})(.*)$/u.exec(raw)
    if (fence) {
      if (!hidden) lines.push(raw)
      if (match?.[2]?.startsWith(fence) && !match[3]!.trim()) { fence = ''; hidden = false }
    } else if (match && !(match[2]![0] === '`' && match[3]!.includes('`'))) {
      prefix = match[1]!
      fence = match[2]!
      hidden = role === 'assistant' && /^citer-next(?:[^\w-]|$)/iu.test(match[3]!.trim())
      if (!hidden) lines.push(raw)
    } else {
      // A Setext underline would otherwise promote the previous paragraph above the Q&A section.
      const heading = /^ {0,3}(#{1,6})(?=\s|$)/u
      const safe = /^ {0,3}(?:-+|=+)\s*$/u.test(raw) ? ''
        : raw.replace(heading, (_, marks: string) => '#'.repeat(Math.min(6, marks.length + 3)))
      lines.push(inline(safe, citations))
    }
  }
  if (fence && !hidden) lines.push(prefix + fence)
  return lines.join('\n').trimEnd().replace(/^\n+/u, '')
}

function sceneBody(scene: NoteScene, note: Note): string[] {
  const zh = note.language === 'zh'
  const paragraphs: string[] = [], checks: string[] = []
  const places = new Set<string>()
  let paragraph = ''
  for (const { id, spec } of scene.beats) {
    const say = line((spec.say ?? '').replace(/\[\[\s*[\w-]{1,32}\s*\]\]/gu, '')).replace(/^(?=#|`{3}|~{3})/u, '\\')
    if (paragraph && (spec.chapter || paragraph.length > (zh ? 140 : 360))) {
      paragraphs.push(paragraph)
      paragraph = ''
    }
    if (say) paragraph += (paragraph && !zh ? ' ' : '') + say
    if (spec.code) {
      const { file, look, note: caption } = spec.code
      const { from, to, side } = look ?? spec.code
      const path = (note.paths.get(file) ?? file).replace(/[\r\n`]/gu, ' ')
      const before = side === 'old' ? (zh ? '（改前）' : ' (before)') : ''
      places.add(`- \`${path}:${from}${to > from ? `–${to}` : ''}${before}\`${caption ? ` ${line(caption)}` : ''}`)
    }
    if (typeof spec.then === 'object') {
      const { ask, explain, choices, answer } = spec.then.check
      const response = note.answers.get(`${scene.id}/${id}`)
      const right = answer === undefined ? undefined : choices?.[answer]
      const parts = [`> [!question] ${line(ask)}`]
      if (response) {
        parts.push(`> ${zh ? '你的回答：' : 'Your answer: '}${line(response.answer)}`)
        if (response.correct !== undefined) {
          const result = response.correct ? (zh ? '✓ 对' : '✓ Correct') : (zh ? '✗ 不对' : '✗ Incorrect')
          parts.push(`> **${result}**`)
        }
      }
      if (right && !response?.correct) parts.push(`> ${zh ? '参考答案：' : 'Answer: '}${line(right)}`)
      if (explain) parts.push(`> ${line(explain)}`)
      checks.push(parts.join('  \n'))
    }
  }
  if (paragraph) paragraphs.push(paragraph)
  if (places.size) paragraphs.push([...places].join('\n'))
  return [...paragraphs, ...checks]
}

/** Stop at a structural boundary rather than splitting a code fence, formula or callout at the byte limit. */
export function markdown(note: Note, pictures: ReadonlyMap<string, string>) {
  const zh = note.language === 'zh'
  const seconds = Math.round(note.scenes.reduce((sum, scene) => sum + scene.endMs, 0) / 1000)
  const minutes = Math.floor(seconds / 60)
  const duration = zh ? `讲了 ${minutes ? `${minutes} 分 ` : ''}${seconds % 60} 秒` : `${minutes ? `${minutes} min ` : ''}${seconds % 60} sec`
  const source = note.source && (zh ? `来自主对话「${line(note.source)}」` : `From “${line(note.source)}”`)
  const intro = [source, seconds && duration].filter(Boolean).join(' · ')
  const header = ['---', `created: ${JSON.stringify(note.date)}`, 'source: "Citer"', `topic: ${JSON.stringify(note.topicId)}`, 'tags: ["citer"]', '---',
    `# ${line(note.title.slice(0, 512)) || 'Citer'}`].join('\n')
  const blocks = [header]
  let bytes = Buffer.byteLength(header), truncated = note.truncated, missing = 0, count = 0
  function add(block: string) {
    bytes += Buffer.byteLength(block) + 2
    if (bytes > NOTE_BYTES - 256) { truncated = true; return false }
    blocks.push(block)
    return true
  }
  if (intro) add(`> ${intro}`)
  for (const scene of note.scenes) {
    const image = pictures.get(scene.id)
    const { code, title } = scene.spec
    const number = !code ? count + 1 : code.kind === 'change' ? code.n : undefined
    const parts = [`## ${number === undefined ? '' : `${number}. `}${line(title)}`]
    if (image) parts.push(`![${zh ? '板书' : 'Board'}](${image})`)
    if (!add([...parts, ...sceneBody(scene, note)].join('\n\n'))) break
    if (!image) missing++
    count++
  }
  let chat = false, needsAnswerLabel = false
  for (const message of note.messages) {
    if (bytes > NOTE_BYTES - 256) break
    const text = conversationText(message)
    if (!text.trim()) continue
    const parts = chat ? [] : [zh ? '## 问答' : '## Q&A']
    if (message.role === 'assistant') {
      if (needsAnswerLabel) parts.push(zh ? '#### 回答' : '#### Answer')
      parts.push(text)
      needsAnswerLabel = false
    } else {
      needsAnswerLabel = text.length > 100 || /[\n]|^\s*[>#`~]/u.test(text)
      if (needsAnswerLabel) parts.push(zh ? '### 我' : '### Me', text)
      else parts.push((zh ? '### 我：' : '### Me: ') + text.trim())
    }
    if (!add(parts.join('\n\n'))) break
    chat = true
  }
  if (missing) blocks.push(zh ? `> 有 ${missing} 张板书未能导出。` : `> Board images not exported: ${missing}.`)
  // The note is held in memory before it is written, so it stays below NOTE_BYTES; the Topic keeps everything.
  const topic = line(note.title.slice(0, 512)) || 'Citer'
  if (truncated) blocks.push(zh ? `> 笔记超过 2 MB，后面的部分没有收录；完整内容在 Citer 的 Topic「${topic}」里。`
    : `> The note is longer than 2 MB, so its end is left out; everything is in the Citer Topic “${topic}”.`)
  return { text: `${blocks.join('\n\n')}\n`, omitted: truncated || missing > 0, count, empty: !chat && !count && !truncated }
}
