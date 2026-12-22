/** A live-only fold. It retains small excerpts, never Session events, tool payloads or reasoning blocks. */
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { MARKER_LIMIT, type TeacherMarker } from '../../shared/teacher.ts'
import { messageText, spanHash } from '../evidence.ts'

type Call = { seq: number; command: string; key: string } | { seq: number; edits: Edit[] }
interface Edit { file: string; excerpt: string; api: boolean }
interface Evidence { seqs: number[]; text: string }

/** Refresh a bounded insertion-ordered index, evicting the oldest key. */
export function remember<T>(map: Map<string, T>, key: string, item: T, limit = 32): void {
  map.delete(key)
  map.set(key, item)
  if (map.size > limit) map.delete(map.keys().next().value as string)
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/u, '')}…`
}

function line(text: string): string {
  return text.trim().replace(/\s+/gu, ' ')
}

/** Prefer the actual diagnostic over the stack trace at the end of a long failed test run. */
function outputExcerpt(result: string, failed: boolean): string {
  if (result.length <= 300) return line(result)
  const at = failed ? result.search(/(?:AssertionError|not ok \d+|expected\b|error TS\d+|\bFAIL\b|断言失败|预期)/iu) : -1
  const from = at >= 0 ? at : result.length - 300
  const part = result.slice(from, from + 300).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/gu, '')
  return `${from ? '…' : ''}${line(part)}${from + 300 < result.length ? '…' : ''}`
}

// Only changed declarations count. A nearby unchanged export in patch context is not evidence.
const declaration = /^(?:export\s+(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:class|const|enum|function|interface|let|type|var)\b|export\s*[{*]|(?:app|router)\.(?:get|post|put|delete|patch)\s*\(|(?:process\.env\.|@Remote\())/u

function edit(file: string, before: string[], after: string[]): Edit[] {
  if (!file || file.length > 512 || /[\r\n]/u.test(file)) return []
  const old = new Set(before.map(line).filter(Boolean))
  const next = new Set(after.map(line).filter(Boolean))
  const removed = [...old].filter(value => !next.has(value))
  const added = [...next].filter(value => !old.has(value))
  if (!removed.length && !added.length) return []
  const config = /(?:^|[\\/])(?:config|settings)(?:\.[\w-]+)*\.(?:json|ya?ml|toml)$/iu.test(file)
  const api = (text: string) => declaration.test(text) || (config && /^["']?[\w.-]+["']?\s*[:=]/u.test(text))
  const minus = removed.find(api) ?? removed[0]
  const plus = added.find(api) ?? added[0]
  const excerpt = [minus && `- ${clip(minus, 144)}`, plus && `+ ${clip(plus, 144)}`].filter(Boolean).join('\n')
  return [{ file, excerpt, api: removed.some(api) || added.some(api) }]
}

function edits(name: string, args: Record<string, unknown>): Edit[] {
  if (name === 'apply_patch' && typeof args.input === 'string') {
    return args.input.split(/^\*\*\* (?:Update|Add|Delete) File: /mu).slice(1, 9).flatMap(section => {
      const [file, ...body] = section.split(/\r?\n/u)
      const changes = (sign: string) => body.filter(row => row.startsWith(sign)).map(row => row.slice(1))
      return edit(file ?? '', changes('-'), changes('+'))
    })
  }
  if (typeof args.file_path !== 'string') return []
  if (name === 'edit' && typeof args.old_string === 'string' && typeof args.new_string === 'string') {
    return edit(args.file_path, args.old_string.split('\n'), args.new_string.split('\n'))
  }
  if (name === 'write' && typeof args.content === 'string') {
    // A whole-file write contains no before image; it cannot establish an API change by itself.
    return [{ file: args.file_path, excerpt: clip(line(args.content), 200), api: false }]
      .filter(item => item.file.length > 0 && item.file.length <= 512 && !/[\r\n]/u.test(item.file))
  }
  return []
}

function callOf(seq: number, name: string, raw: string): Call | undefined {
  if (raw.length > 65536 || !['pwsh', 'bash', 'apply_patch', 'edit', 'write'].includes(name)) return
  let args: Record<string, unknown>
  try { args = JSON.parse(raw) } catch (_invalidArguments) { return }
  if (args === null || typeof args !== 'object') return
  if (name === 'pwsh' || name === 'bash') {
    if (typeof args.command !== 'string' || args.run_in_background === true) return
    if (args.workdir !== undefined && typeof args.workdir !== 'string') return
    const command = args.command.trim()
    if (!command || command.length > 2048) return
    // Do not pair different suites, targets or working directories, even under the same test runner.
    const family = command.replace(/\s+--(?:verbose|silent|quiet)$/u, '')
    return { seq, command: clip(line(command), 180), key: spanHash(JSON.stringify([name, args.workdir ?? '', family])) }
  }
  const files = edits(name, args)
  return files.length ? { seq, edits: files } : undefined
}

const correction = /(?:^|[.!?。！？\n][ \t]*)(?:更正[：:,，]|纠正一下|我(?:刚才|之前|前面)?(?:说错了|判断错了|弄错了|看错了)|correction[: ,]|i was (?:wrong|mistaken)\b|i (?:misspoke|stand corrected)\b)/iu

/** One detector per watched source. A successful call needs both a committed request and its matching result. */
export class TeacherDetector {
  readonly markers = new Map<string, TeacherMarker>()
  readonly #pending = new Map<string, Call>()
  readonly #failed = new Map<string, Evidence>()
  readonly #files = new Map<string, Evidence>()
  #statement: Evidence | undefined
  #last = -1

  /** Returns true only if the marker list changed. */
  append(event: SessionEvent): boolean {
    if (event.seq <= this.#last) return false
    this.#last = event.seq
    if (event.type === 'assistant/message' && !event.data.interrupted) {
      const { content } = event.data.message
      for (const block of content) {
        if (block.type === 'tool-call') this.#call(event.seq, block.id, block.name, block.arguments)
      }
      const text = messageText(content).trim()
      if (!text) return false
      const previous = this.#statement
      const at = text.search(correction)
      const current = { seqs: [event.seq], text: `#${event.seq} assistant: ${clip(line(text.slice(Math.max(0, at))), 320)}` }
      this.#statement = current
      if (at < 0 || !previous) return false
      this.#mark('corrected', '', [previous, current])
      return true
    }
    if (event.type === 'tool/call') this.#call(event.seq, event.data.callId, event.data.name, event.data.arguments)
    if (event.type !== 'tool/result') return false
    const { message, error } = event.data
    const call = this.#pending.get(message.toolCallId)
    if (!call) return false
    this.#pending.delete(message.toolCallId)
    if (message.isError || error) return false
    const seqs = [call.seq, event.seq]
    if ('command' in call) {
      // DSH's bash/pwsh render a nonzero exit as a trailing marker, not a tool error.
      const result = messageText(message.content).trim()
      if (!result || /\[(?:stopped:|timed out|killed by signal:|sandbox:|still running|job )/iu.test(result)) return false
      const exit = /(?:^|\n)\[exit code: (-?\d{1,10}|null)\]$/u.exec(result)?.[1] ?? '0'
      if (exit === 'null') return false
      const evidence = { seqs, text: `#${call.seq} $ ${call.command}\n#${event.seq} exit ${exit}: ${outputExcerpt(result, exit !== '0')}` }
      if (exit !== '0') {
        remember(this.#failed, call.key, evidence)
        return false
      }
      const failed = this.#failed.get(call.key)
      if (!failed) return false
      this.#failed.delete(call.key)
      this.#mark('recovered', call.command, [failed, evidence])
      return true
    }
    let changed = false
    for (const { file, excerpt, api } of call.edits) {
      const evidence = { seqs, text: `#${call.seq} edit (#${event.seq} applied)\n${excerpt}` }
      const key = file.replaceAll('\\', '/')
      const prior = this.#files.get(key)
      remember(this.#files, key, evidence)
      if (!api && !prior) continue
      this.#mark(api ? 'interface' : 'revised', file, prior ? [prior, evidence] : [evidence])
      changed = true
    }
    return changed
  }

  #call(seq: number, id: string, name: string, args: string): void {
    if (id.length > 256 || this.#pending.has(id)) return
    const call = callOf(seq, name, args)
    if (call) remember(this.#pending, id, call)
  }

  #mark(reason: TeacherMarker['reason'], subject: string, evidence: Evidence[]): void {
    const seqs = evidence.flatMap(item => item.seqs)
    const file = reason === 'interface' || reason === 'revised' ? ` · ${subject}` : ''
    const quote = [`Source excerpts${file}`, ...evidence.map(item => item.text)].join('\n').trimEnd()
    const id = spanHash(quote)
    remember(this.markers, id, { id, seqs, quote, reason, subject }, MARKER_LIMIT)
  }
}
