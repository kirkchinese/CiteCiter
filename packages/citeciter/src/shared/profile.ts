/** A profile name is a Markdown stem, not a path. User saves carry a revision to protect concurrent Topic edits. */
import { z } from 'zod'
import { sessionIdSchema } from './ids.ts'
import type { MethodSpec } from './remote-spec.ts'

export const PROFILE_BYTES = 4096
export const SUBJECT_BYTES = 8192
export const profileName = z.string().min(1).max(64).regex(/^[^<>:"/\\|?*\u0000-\u001f]+$/u)
  .refine(name => name === name.trim() && !/^\.|\.$|^(?:con|aux|nul|prn|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(name))
const entry = z.strictObject({
  name: profileName, title: z.string().max(160), id: z.string().max(80),
  kind: z.enum(['subject', 'answers']), count: z.int().nonnegative(), updatedAt: z.number().nonnegative(),
})
const revision = z.string().max(64)
const text = z.string().max(SUBJECT_BYTES)
const file = z.strictObject({ name: profileName })
const path = z.string().max(1024)
export const PROFILE_SCHEMAS = {
  ProfileEmpty: z.strictObject({}),
  ProfileList: z.strictObject({ files: z.array(entry) }),
  ProfileVaults: z.strictObject({ vaults: z.array(path) }),
  ProfileVault: z.strictObject({ folder: path }),
  ProfileFile: file,
  ProfileBody: file.extend({ text, revision }),
  ProfileSave: file.extend({ text: text.nullable(), revision }),
  ProfileAnswer: z.strictObject({
    topicId: sessionIdSchema, sceneId: z.string().min(1).max(512), beatId: z.string().min(1).max(512),
    question: z.string().min(1).max(4096), answer: z.string().min(1).max(4096), correct: z.boolean().optional(),
  }),
  ProfileAck: z.strictObject({ ok: z.literal(true) }),
}

export const PROFILE_METHODS = {
  profileList: { mode: 'unary', input: 'ProfileEmpty', result: 'ProfileList' },
  profileVaults: { mode: 'unary', input: 'ProfileEmpty', result: 'ProfileVaults' },
  profileValidateVault: { mode: 'unary', input: 'ProfileVault', result: 'ProfileAck' },
  profileRead: { mode: 'unary', input: 'ProfileFile', result: 'ProfileBody' },
  profileSave: { mode: 'unary', input: 'ProfileSave', result: 'ProfileBody' },
  profileAnswer: { mode: 'unary', input: 'ProfileAnswer', result: 'ProfileAck' },
} as const satisfies Record<string, MethodSpec>

export type ProfileAnswer = z.infer<typeof PROFILE_SCHEMAS.ProfileAnswer>
export type ProfileBody = z.infer<typeof PROFILE_SCHEMAS.ProfileBody>
export type ProfileSave = z.infer<typeof PROFILE_SCHEMAS.ProfileSave>
export type ProfileList = z.infer<typeof PROFILE_SCHEMAS.ProfileList>
export type ProfileEntry = z.infer<typeof entry>
export const POINT_STATES = ['knows', 'unsure', 'prefers'] as const
export type PointState = (typeof POINT_STATES)[number]
export interface ProfilePoint { id: string; state: PointState | 'answers'; text: string; line: number }

/** Recognize Citer lines only; keep any user-written Markdown around them intact when editing. */
export function pointsOf(text: string): ProfilePoint[] {
  const points: ProfilePoint[] = []
  const lines = text.split('\n')
  for (let line = 0; line < lines.length; line++) {
    const match = /^- \[([a-f0-9]{8}|[a-f0-9]{16})\] (?:(knows|unsure|prefers): )?(.+)$/u.exec(lines[line]!.trimEnd())
    if (match) points.push({ id: match[1]!, state: (match[2] ?? 'answers') as ProfilePoint['state'], text: match[3]!, line })
  }
  return points
}

export function editPoint(body: string, point: ProfilePoint, change: Pick<ProfilePoint, 'text' | 'state'> | null): string {
  const lines = body.split('\n')
  if (change === null) lines.splice(point.line, 1)
  else lines[point.line] = `- [${point.id}] ${change.state === 'answers' ? '' : `${change.state}: `}${change.text.trim().replace(/[\r\n]+/gu, ' ')}`
  return lines.join('\n')
}

export const FOCUS = ['engineering', 'learning', 'balanced'] as const
export type Focus = (typeof FOCUS)[number]

/** Only parse our own frontmatter field; everything after it is the user's editable Markdown. */
export function readProfile(text: string): { focus: Focus | undefined; background: string } {
  const body = text.replace(/\r\n?/gu, '\n')
  const header = /^---\n[\s\S]*?\n---(?:\n|$)/u.exec(body)?.[0] ?? ''
  const value = /^  focus: (\w+)$/mu.exec(header)?.[1]
  return { focus: FOCUS.find(entry => entry === value), background: body.slice(header.length).trim() }
}

export function markdown(name: string, type: 'subject' | 'profile' | 'answers', body: string, focus?: Focus, id?: string): string {
  const description = { profile: 'Learner background and subjects', subject: 'Learning notes', answers: 'Pending board answers' }[type]
  return ['---', `name: ${JSON.stringify(name)}`, `description: ${description}`, 'metadata:', `  type: ${type}`,
    ...(id ? [`  id: ${id}`] : []), ...(focus ? [`  focus: ${focus}`] : []), '---', '', body.trim()].join('\n').trimEnd() + '\n'
}
