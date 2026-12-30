import type { ContextFormed, UserMessage } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-llm/types'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { TopicFeature } from '../feature.ts'
import { notice, withNotices } from '../notices.ts'
import { clipQuery } from './bm25.ts'
import type { Receipt } from './recall.ts'
import { PointReads, ProfileStore, sensitive } from './store.ts'
import { validateVault, vaultPath, vaultPrompt } from './vault.ts'

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap {
    'citeciter-answers': { kind: 'citeciter-answers'; revision: string; characters: number } & ContextFormed
    'citeciter-profile': { kind: 'citeciter-profile'; version: string } & ContextFormed
    'citeciter-recall': { kind: 'citeciter-recall'; points: Receipt[] } & ContextFormed
    'citeciter-vault': { kind: 'citeciter-vault'; folder: string } & ContextFormed
  }
}

/** Check answers enter the next user submission as data, not another user action. */
export function answerNotice(text: string, revision: string): UserMessage {
  return notice({ kind: 'citeciter-answers', form: 'notice', summary: 'Citer board answers', revision, characters: text.length },
    `Recent board answers:\n${text.trim()}`)
}

const masteryRule = 'Use knows only when the learner explicitly said or demonstrated it, never because you explained it or found it in a vault.'

const guidance = `Learner profile. citer_profile keeps what this learner knows, what they misunderstand and how they like to be taught, shared by all their Topics. Anything else about the user, their project or how to work belongs in the conversation's own memory when there is one, so a fact is never saved in both.
The notes citeciter-profile and citeciter-recall show the part that matters now. Use them quietly: skip what the learner knows, start where they are unsure, explain the way they prefer; a question about a file, a date or a command needs none of it. What the learner says now counts over a note. When your explanation rests on a knows that was only stated or is older than two months, check it first with one short question, because people forget and overstate.
Focus engineering: assume the basics, answer first, quiz only when asked. Learning: build from first principles and check understanding regularly. Balanced or none: adapt to the question.
Add a note with citer_profile in the same reply, without asking, when the learner
- says how experienced they are with something: knows, basis stated; or how they like things explained: subject "me", prefers;
- explains something correctly in their own words, applies it, or answers right: knows, basis demonstrated;
- shows a wrong idea, or still does not follow after your explanation: unsure, basis stated, with the wrong idea itself, written before you correct it;
- now masters what is recorded as unsure: revise that point.
Most turns need no note. A note is about the learner, so it leaves out what they asked, what you explained, today's task, facts about code or documents, other people, moods, secrets, copied passages and what the profile already says.
A good note still helps in a month and is specific: "takes the gradient for the direction of descent", not "weak in gradient descent". Write it in the learner's language.
Examples. "我做了十年嵌入式 C，第一次碰 React": me, knows, stated, 十年嵌入式 C 经验; React, unsure, 第一次接触 React. "先给例子再讲公式": me, prefers, 先例子后公式. "So with a large step it jumps over the minimum?": Gradient descent, knows, demonstrated, says why a large step overshoots. "帮我看看这个报错": nothing. "记住这个函数在 utils.ts": nothing, that is a fact about code.`

function profileTool(store: ProfileStore, topicId: string, reads: PointReads, started: () => boolean, updates: () => boolean) {
  return defineTool({
    name: 'citer_profile', host: 'independent',
    description: 'Shared learner profile. list: subjects. read: one subject. note: add a point, or revise one by id and version; recalled points can be revised directly. remove: delete a point that the learner calls wrong or that another one replaces. knows needs a basis: the learner said it or showed it, never that you explained it.',
    parameters: {
      action: { type: 'string', enum: ['list', 'read', 'note', 'remove'], required: true },
      subject: { type: 'string', description: 'Readable subject title in the learner’s language, e.g. Stellar parallax. Do not invent a code or filename.' },
      basis: { type: 'string', enum: ['stated', 'demonstrated'], description: 'Required for knows: what the learner did.' },
      id: { type: 'string', description: 'Point id for revision. Omit for a new point.' },
      version: { type: 'string', description: 'Required with id: copy this point’s version from read or recall. Never retry a conflict automatically.' },
      state: { type: 'string', enum: ['knows', 'unsure', 'prefers'] },
      text: { type: 'string', description: 'Note: one short paraphrase, at most 240 characters. Read: optional keyword or id filter.' },
    },
    output: { schema: { type: 'string' }, render: (_args, text) => [{ type: 'text', text }] },
    presentResult(args, result) {
      if ((args.action !== 'note' && args.action !== 'remove') || result.isError || result.content[0]?.type !== 'text') return undefined
      const [path, before, line] = result.content[0].text.split('\n')
      if (!path?.endsWith('.md') || !before) return undefined
      return { card: 'diff', title: `citer_profile · ${path}`, diffs: [{
        path, oldText: before.startsWith('Before: ') ? before.slice('Before: '.length) : null,
        newText: args.action === 'remove' ? '' : (line?.startsWith('After: ') ? line : before).slice('After: '.length),
      }] }
    },
    async execute(args, exec) {
      exec.signal.throwIfAborted()
      if (exec.agent?.session.id !== topicId) throw new Error('Profile access requires its own Topic')
      if (args.action === 'list') {
        // Every subject: a plain-text answer longer than DSH shows inline is saved whole by DSH, which names the file.
        const titles = (await store.list()).filter(item => item.kind === 'subject').map(item => item.title)
        return titles.length ? ['me', ...titles].join('\n') : 'No subjects yet. Read me for general background.'
      }
      const subject = args.subject?.trim()
      if (!subject) throw new Error('Give subject: a readable subject title, or "me" for background and preferences.')
      if (args.action === 'read') {
        const { name, text } = await store.subject(subject)
        if (sensitive(text)) throw new Error('Remove credentials before using this file')
        return `${name}.md\n${reads.read(name, text, args.text) || 'No points recorded yet.'}\n${masteryRule}`
      }
      if (!updates()) throw new Error('The user disabled profile updates. Reading is allowed; do not retry the note.')
      if (!started() || !exec.toolStep) throw new Error('Only a turn the user started can change the profile. If the user asked for a note, tell them what you would note; they can add it in their profile.')
      if (args.action === 'remove') {
        if (!args.id || !args.version) throw new Error('Supply the point id and version to remove it')
        return store.note({ subject, id: args.id, version: args.version, remove: true }, reads)
      }
      if (!args.state || !args.text) throw new Error('Supply state and text for a note')
      if (args.state === 'knows' && !args.basis) throw new Error(`${masteryRule} Supply basis or do not save this point.`)
      return store.note({ subject, id: args.id, version: args.version, state: args.state, text: args.text, basis: args.basis }, reads)
    },
  })
}

interface Admission {
  reads: PointReads
  calls: Set<string>
  profile?: { seq: number; version: string }
  vault?: { seq: number; folder: string }
  answers?: { revision: string; characters: number }
}

function admission(): Admission { return { reads: new PointReads(), calls: new Set() } }

/** Preserve the two ends of the whole user batch, including Markdown quotes, without copying large excerpts. */
function recallQuery(messages: readonly UserMessage[]): string {
  let text = ''
  for (const message of messages) {
    if (message.source.kind !== 'user') continue
    for (const block of message.content ?? []) {
      if (block.type !== 'text' || !block.text) continue
      const line = clipQuery(block.text)
      text = text ? clipQuery(`${text}\n${line}`) : line
    }
  }
  return text
}

/** Track only visible notice identities. Compaction can replace either notice independently. */
function applyNotice(state: Admission, event: SessionEvent): void {
  const replacement = event.surfaceOp
  if (replacement && replacement !== 'append') {
    state.reads.compact(replacement.startSeq, replacement.endSeq)
    for (const key of ['profile', 'vault'] as const) {
      const seq = state[key]?.seq
      if (seq !== undefined && seq >= replacement.startSeq && seq <= replacement.endSeq) delete state[key]
    }
  }
  if (event.type === 'tool/call' && event.data.name === 'citer_profile') state.calls.add(event.data.callId)
  if (event.type === 'tool/result' && state.calls.delete(event.data.message.toolCallId) && !event.data.message.isError) {
    const block = event.data.message.content[0]
    if (block?.type !== 'text') return
    const name = /^(.+)\.md\n/u.exec(block.text)?.[1]
    if (!name) return
    for (const match of block.text.matchAll(/^(?:After: )?- \[([a-f0-9]{8})\] .+?(?: \(version: ([a-f0-9]{16})\)|\nVersion: ([a-f0-9]{16}))$/gmu)) {
      state.reads.admit({ name, id: match[1]!, version: (match[2] ?? match[3])! }, event.seq)
    }
  }
  if (event.type !== 'user/message') return
  const { source } = event.data
  if (source.kind === 'citeciter-profile') state.profile = { seq: event.seq, version: source.version }
  if (source.kind === 'citeciter-recall') for (const item of source.points) state.reads.admit(item, event.seq)
  if (source.kind === 'citeciter-vault') state.vault = { seq: event.seq, folder: source.folder }
  if (source.kind === 'citeciter-answers') state.answers = { revision: source.revision, characters: source.characters }
}

export function profileFeature(store: ProfileStore, vault: () => string, updates = () => true): TopicFeature {
  const restored = new Map<string, Admission>()
  return {
    name: 'profile',
    prompt: guidance,
    fold: {
      restored(topicId, events) {
        const state = admission()
        for (const event of events) applyNotice(state, event)
        restored.set(topicId, state)
      },
      appended() { /* The agent-scoped listener also acknowledges pending board answers. */ },
      released(topicId) { restored.delete(topicId) },
    },
    async setup(ctx, { topicId, agent }) {
      let started = false
      const state = restored.get(topicId) ?? admission()
      const acknowledge = (receipt: { revision: string; characters: number }) => store.acknowledge(topicId, receipt)
        .catch(error => ctx.logger.warn('Could not clear board answers: %s', error))
      // A crash can separate the committed notice and its acknowledgement. New answer batches have unique ids.
      if (state.answers) await acknowledge(state.answers)
      ctx.tools.register(profileTool(store, topicId, state.reads, () => started, updates))
      withNotices(ctx, async messages => {
        const notices: UserMessage[] = []
        let folder = vaultPath(vault())
        if (folder) {
          try { await validateVault(folder, store.dir) } catch (_unsafeOrUnavailableVault) { folder = '' }
        }
        if ((state.vault?.folder ?? '') !== folder) notices.push(notice({ kind: 'citeciter-vault', form: 'notice', summary: 'Updated Citer vault', folder },
          vaultPrompt(folder) || 'Stop using the earlier Obsidian vault. No vault is connected.'))
        try {
          const file = await store.pending(topicId)
          if (file.text.trim() && !sensitive(file.text)) {
            notices.push(answerNotice(file.text, file.revision))
          }
          const snapshot = await store.snapshot(state.profile?.version)
          if (snapshot) notices.push(notice({ kind: 'citeciter-profile', form: 'notice', summary: 'Citer learner profile', version: snapshot.version },
            `citeciter-profile: the learner's profile.\n${snapshot.text}`))
          const recalled = await store.recall(recallQuery(messages), state.reads)
          if (recalled) notices.push(notice({ kind: 'citeciter-recall', form: 'notice', summary: 'Citer learner notes', points: recalled.points }, recalled.text))
        } catch (error) { ctx.logger.warn('Could not read Citer learner data: %s', error) }
        return notices
      })
      ctx.on('session/event', (session, event) => {
        if (session.id !== agent.session.id) return
        applyNotice(state, event)
        if (event.type === 'turn/end') started = false
        if (event.type !== 'user/message') return
        if (event.data.source.kind === 'user') started = true
        if (event.data.source.kind === 'citeciter-answers') void acknowledge(event.data.source)
      })
    },
    deleting: topicId => store.clearAnswers(topicId),
  }
}
