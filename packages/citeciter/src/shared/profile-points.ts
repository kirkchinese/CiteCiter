import type { Focus } from './profile.ts'

export const POINT_STATES = ['knows', 'unsure', 'prefers'] as const
export type PointState = (typeof POINT_STATES)[number]
export type PointBasis = 'stated' | 'demonstrated' | 'answered' | 'missed' | 'explained'
export interface ProfilePoint {
  id: string; state: PointState | 'answers'; text: string; line: number
  date?: string; basis?: PointBasis; previous?: { state: PointState; date?: string }
}

/** Date in the writer's local calendar, not the preceding UTC day. */
export function today(now = new Date()): string {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

const stamp = / \((?:(\d{4}-\d{2}-\d{2})(?:, )?)?(stated|demonstrated|answered|missed|explained)?(?:; (knows|unsure|prefers)(?: (\d{4}-\d{2}-\d{2}))?)?\)$/u

/** Keep only the most recent transition; a text correction is not new evidence. */
export function pointLine(id: string, state: PointState, text: string, basis: PointBasis, prior?: ProfilePoint): string {
  const previous = prior && prior.state !== state && prior.state !== 'answers' ? prior : prior?.previous
  const history = previous ? `; ${previous.state}${previous.date ? ` ${previous.date}` : ''}` : ''
  return `- [${id}] ${state}: ${text} (${today()}, ${basis}${history})`
}

/** Recognize Citer lines only; keep any user-written Markdown around them intact when editing. */
export function pointsOf(text: string): ProfilePoint[] {
  const points: ProfilePoint[] = []
  const lines = text.split('\n')
  for (let line = 0; line < lines.length; line++) {
    const match = /^- \[([a-f0-9]{8}|[a-f0-9]{16})\] (?:(knows|unsure|prefers): )?(.+)$/u.exec(lines[line]!.trimEnd())
    if (!match) continue
    const point: ProfilePoint = { id: match[1]!, state: (match[2] ?? 'answers') as ProfilePoint['state'], text: match[3]!, line }
    const meta = match[2] && stamp.exec(point.text)
    if (meta && meta.index && (meta[1] || meta[2])) {
      point.text = point.text.slice(0, meta.index)
      if (meta[1]) point.date = meta[1]
      if (meta[2]) point.basis = meta[2] as PointBasis
      if (meta[3]) point.previous = { state: meta[3] as PointState, ...(meta[4] && { date: meta[4] }) }
    }
    points.push(point)
  }
  return points
}

export function editPoint(body: string, point: ProfilePoint, change: Pick<ProfilePoint, 'text' | 'state'> | null): string {
  const lines = body.split('\n')
  if (change === null) lines.splice(point.line, 1)
  else {
    const original = lines[point.line]!
    const text = change.text.trim().replace(/[\r\n]+/gu, ' ')
    if (change.state === point.state || change.state === 'answers') {
      const start = `- [${point.id}] ${point.state === 'answers' ? '' : `${point.state}: `}`.length
      lines[point.line] = original.slice(0, start) + text + original.slice(start + point.text.length)
    } else lines[point.line] = pointLine(point.id, change.state, text, 'stated', point) + (original.endsWith('\r') ? '\r' : '')
  }
  return lines.join('\n')
}

export function markdown(name: string, type: 'subject' | 'profile' | 'answers', body: string, focus?: Focus, id?: string): string {
  const description = { profile: 'Learner background and subjects', subject: 'Learning notes', answers: 'Pending board answers' }[type]
  return ['---', `name: ${JSON.stringify(name)}`, `description: ${description}`, 'metadata:', `  type: ${type}`,
    ...(id ? [`  id: ${id}`] : []), ...(focus ? [`  focus: ${focus}`] : []), '---', '', body.trim()].join('\n').trimEnd() + '\n'
}
