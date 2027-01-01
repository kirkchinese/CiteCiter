// Throw-away lab homes only: provider `scripted`, models `script` and `script-b`. It answers from a script instead of a
// real model, so whole flows (board, marks, code lectures) run through DSH's own loop, tools and pages without cost.
//
// The steps of a turn come from the newest message that carries them:
//   SCRIPT [{"tool":"pwsh","args":{"command":"git log -1"}},{"text":"Done."}]      one entry is one model step
//   SCRIPT [[{"text":"a"},{"tool":"x","args":{}},{"tool":"y","args":{}}],{"text":"b"}]   an inner list is several blocks of one step
// or from scenes.mjs beside this file (`export default (text, step, request) => blocks | undefined`).
// `$RESULT` in a text is the text of the last tool result. Every request is written to $DSH_HOME/script-requests/.
// The adapter registers only when $DSH_HOME holds the file `walk-home`, which only `pnpm lab walk` writes.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'

export const inject = ['llm']
const PROVIDER = 'scripted'
const SCENES = fileURLToPath(new URL('./scenes.mjs', import.meta.url))
const words = message => (message.content ?? []).map(block => block.type === 'text' ? block.text : block.type === 'tool-result' ? words(block) : '').join('\n')
const wait = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(signal.reason)
  const timer = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason) }, { once: true })
})

/** The first balanced JSON array after the word SCRIPT. */
function inline(text) {
  const at = text.indexOf('SCRIPT [')
  if (at < 0) return undefined
  const from = at + 7
  let depth = 0, quoted = false
  for (let i = from; i < text.length; i++) {
    const c = text[i]
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; continue }
    if (c === '"') quoted = true
    else if (c === '[' || c === '{') depth++
    else if ((c === ']' || c === '}') && --depth === 0) return JSON.parse(text.slice(from, i + 1))
  }
  return undefined
}

let count = 0
class Script extends LlmAdapter {
  providerInfo(provider) { return { id: provider, name: 'Script' } }
  // `script-b` answers the same; it only lets a test tell two model choices apart.
  listModels(provider) { return Promise.resolve([{ provider, id: 'script', name: 'Script', inputModalities: ['text', 'image'] }, { provider, id: 'script-b', name: 'Script B', inputModalities: ['text', 'image'] }]) }
  resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model === 'script-b' ? 'Script B' : 'Script', inputModalities: ['text', 'image'], context: { contextWindow: 1_000_000 } }) }

  async *stream(options) {
    const { messages, tools = [], signal } = options
    const system = options.system ?? messages.filter(m => m.role === 'system').map(words).join('\n')
    // The turn's own message is the newest one a person or another agent wrote; Citer's and DSH's notices follow it.
    const spoken = messages.findLastIndex(m => m.role === 'user' && /^(user|agent-message|subagent-settled|schedule|goal)$/u.test(m.source?.kind ?? 'user'))
    const text = spoken < 0 ? '' : words(messages[spoken])
    const step = messages.slice(spoken + 1).filter(m => m.role === 'assistant').length
    const results = messages.slice(spoken + 1).filter(m => m.role === 'tool' || m.role === 'tool-result').map(words)
    const request = { at: new Date().toISOString(), n: ++count, session: options.sessionId, purpose: options.purpose, step, text,
      systemBytes: Buffer.byteLength(system), toolBytes: Buffer.byteLength(JSON.stringify(tools)), messageBytes: Buffer.byteLength(JSON.stringify(messages)),
      tools: tools.map(t => t.name), messages: messages.map(m => ({ role: m.role, source: m.source?.kind, text: words(m).slice(0, 4000), calls: (m.content ?? []).filter(b => b.type === 'tool-call').map(b => b.name) })) }
    const dir = join(process.env.DSH_HOME, 'script-requests')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${String(count).padStart(4, '0')}.json`), JSON.stringify({ ...request, system, schemas: tools }, null, 1))

    let blocks
    // A title is the first words its conversation was asked, so a walk can tell conversations apart in lists.
    if (options.purpose) {
      // DSH asks with "…from this JSON array of human messages:\n[{"seq":8,"text":"…"}]".
      const asked = messages.map(words).join('\n')
      let said = ''
      try { said = String(JSON.parse(asked.slice(asked.indexOf('['))).find(m => m.text)?.text ?? '') } catch (_notJson) { said = '' }
      said = said.replace(/^SCRIPT .*$/su, '').replace(/\s+/gu, ' ').trim().slice(0, 14)
      blocks = [{ text: said || '脚本标题' }]
    }
    else {
      const steps = inline(text)
      if (steps) blocks = steps[step]
      if (!blocks) {
        try { blocks = await (await import(`${new URL('./scenes.mjs', import.meta.url)}?t=${statSync(SCENES).mtimeMs}`)).default(text, step, { ...request, results, all: messages }) } catch (error) { blocks = [{ text: `scenes.mjs failed: ${error}` }] }
      }
    }
    blocks = blocks === undefined ? [{ text: '（脚本里没有下一步。）' }] : Array.isArray(blocks) ? blocks : [blocks]
    let out = 0, called = false
    for (const [index, block] of blocks.entries()) {
      signal?.throwIfAborted()
      if (block.wait) await wait(block.wait, signal)
      const speed = block.ms ?? 12
      if (block.tool) {
        called = true
        const id = `call_${randomUUID().replaceAll('-', '').slice(0, 20)}`
        let name = block.tool, json = typeof block.args === 'string' ? block.args : JSON.stringify(block.args ?? {})
        // The code-mode preset, the default since DSH 0.4.1, offers only `run_code`; a model reaches the other tools from a program.
        if (request.tools.includes('run_code') && !request.tools.includes(name)) {
          json = JSON.stringify({ code: `inspect(await tools.${name}(${json}))`, description: `Use ${name}` })
          name = 'run_code'
        }
        yield { type: 'block-start', index, blockType: 'tool-call' }
        yield { type: 'tool-call-delta', index, id, name, argumentsDelta: '' }
        for (let i = 0; i < json.length; i += 32) { await wait(speed, signal); yield { type: 'tool-call-delta', index, id, argumentsDelta: json.slice(i, i + 32) } }
        yield { type: 'block-end', index, block: { type: 'tool-call', id, name, arguments: json } }
        out += Math.ceil(json.length / 3)
      } else {
        const kind = block.think ? 'reasoning' : 'text'
        const body = String(block.think ?? block.text ?? '').replaceAll('$RESULT', results.at(-1) ?? '')
        yield { type: 'block-start', index, blockType: kind }
        const size = block.chunk ?? 12
        for (let i = 0; i < body.length; i += size) { await wait(speed, signal); yield { type: `${kind}-delta`, index, text: body.slice(i, i + size) } }
        yield { type: 'block-end', index, block: { type: kind, text: body } }
        out += Math.ceil(body.length / 2)
      }
    }
    const prompt = Math.ceil((request.toolBytes + request.messageBytes) / 3.6), fresh = step ? Math.min(prompt, 1200) : Math.ceil(prompt / 4)
    yield { type: 'usage', usage: { inputTokens: fresh, cacheReadTokens: prompt - fresh, outputTokens: out, totalTokens: prompt + out } }
    yield { type: 'finish', reason: { kind: called ? 'tool-calls' : 'stop' } }
  }
}

export function apply(ctx) {
  const home = process.env.DSH_HOME
  if (!home || !existsSync(join(home, 'walk-home'))) return
  ctx.llm.registerAdapter([PROVIDER], new Script())
}
