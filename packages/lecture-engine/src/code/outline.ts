import type { BeatSpec, SceneSpec } from '../protocol/types.ts'
import type { CodeEffect, CodeOutline, CodePartRow } from './types.ts'

interface Part { readonly spec: SceneSpec; readonly beats: readonly { readonly spec: BeatSpec }[] }

/** Works on the feed or the full engine. A plan is replaced by number, not title: titles often change during teaching. */
export function codeOutline(scenes: readonly Part[], writing: boolean): CodeOutline {
  const parts: CodePartRow[] = []
  const effects: CodeEffect[] = []
  let overview: CodeOutline['overview']
  let plan: readonly string[] = [], count = 0
  const planned = () => {
    while (count < plan.length) parts.push({ kind: 'change', title: plan[count]!, n: ++count, state: 'planned' })
  }
  for (const [scene, { spec, beats }] of scenes.entries()) {
    const code = spec.code
    if (!code) continue
    if (code.kind === 'overview') {
      overview = { before: code.before, after: code.after }
      plan = code.plan ?? []
    }
    if (code.kind === 'change') count = code.n ?? count + 1
    if (code.kind === 'effect') { planned(); effects.push(...(code.effects ?? [])) }
    const first = beats.find(b => b.spec.code)?.spec.code
    const location = first?.look ?? first
    parts.push({ kind: code.kind, title: spec.title, scene, state: writing && scene === scenes.length - 1 ? 'writing' : 'ready',
      ...(code.n ? { n: code.n } : {}), ...(code.reason ? { reason: code.reason } : {}),
      ...(first && location ? { place: { file: first.file, line: location.from,
        ...(location.to > location.from ? { to: location.to } : {}),
        ...(location.side === 'old' ? { side: 'old' as const } : {}) } } : {}) })
  }
  planned()
  return { parts, effects, ...(overview ? { overview } : {}) }
}
