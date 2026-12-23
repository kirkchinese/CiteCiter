import { markdown, pointsOf } from '../../shared/profile-points.ts'
import { readProfile, type Focus, type ProfileBody } from '../../shared/profile.ts'

/** Keep the learner's prose separate from the typed points appended by the agent. */
export function personalNotes(text: string) {
  const { background } = readProfile(text)
  const typed = new Set(pointsOf(background).filter(p => p.state !== 'answers').map(p => p.line))
  const lines = background.split('\n')
  return {
    prose: lines.filter((_, i) => !typed.has(i)).join('\n').trim(),
    points: lines.filter((_, i) => typed.has(i)).join('\n'),
  }
}

export function backgroundChange(file: ProfileBody, prose: string, focus: Focus): string {
  const { points } = personalNotes(file.text)
  const header = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u.exec(file.text)?.[0]
  const body = [prose.trim(), points].filter(Boolean).join('\n\n')
  return header ? `${header.trimEnd()}\n\n${body}\n` : markdown('profile', 'profile', body, focus)
}

/** A style change never accepts a draft argument. Only the explicit background Save path may send new text. */
export function styleChange(file: ProfileBody, focus: Focus) {
  const header = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u.exec(file.text)?.[0]
  const field = `  focus: ${focus}`
  const changed = header && (/^  focus: .*$/mu.test(header) ? header.replace(/^  focus: .*$/mu, field)
    : /^metadata:\r?$/mu.test(header) ? header.replace(/^metadata:/mu, `metadata:\n${field}`)
    : header.replace(/\n---(\r?\n)?$/u, `\nmetadata:\n${field}\n---$1`))
  const text = changed && header ? changed + file.text.slice(header.length) : markdown('profile', 'profile', file.text, focus)
  return { name: file.name, revision: file.revision, text }
}
