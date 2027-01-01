/** The browser supplies board images, never paths, file names or note text. */
import { z } from 'zod'
import { sessionIdSchema } from './ids.ts'
import type { MethodSpec } from './remote-spec.ts'

export const PICTURE_BYTES = 2 * 1024 * 1024
export const PICTURE_COUNT = 40
export const NOTE_BYTES = 2 * 1024 * 1024
export const TOTAL_BYTES = 40 * 1024 * 1024

/** Windows interprets device names even with an extension or a space before it. */
export function reservedName(name: string): boolean {
  return /^(?:con|prn|aux|nul|clock\$|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/iu.test(name)
}

/** One visible relative folder, not a hidden Obsidian configuration path or a Windows short-name alias. */
export function validNotesFolder(value: string): boolean {
  return value.length <= 200 && value.split(/[\\/]/u).every(part => !!part && part === part.trim()
    && !/^[.]|[.]$|[:*?"<>|\p{Cc}]|~\d+(?:\.|$)/u.test(part) && !reservedName(part))
}

const saveId = z.uuid()
const scene = z.string().min(1).max(80)
const refused = z.strictObject({ refused: z.enum(['disabled', 'vault', 'folder', 'full', 'empty', 'expired', 'failed']) })
const begin = z.strictObject({
  topicId: sessionIdSchema,
  language: z.enum(['zh', 'en']),
  /** Date.getTimezoneOffset() at the click, even when the Host is in another time zone. */
  offset: z.int().min(-840).max(840),
})
const started = z.strictObject({
  saveId, scenes: z.array(z.strictObject({ key: scene, title: z.string().max(512) })).max(PICTURE_COUNT),
  earlier: z.iso.date().optional(),
})
const picture = z.strictObject({ saveId, scene, png: z.string().min(1).max(4 * Math.ceil(PICTURE_BYTES / 3)).base64() })
const finish = z.strictObject({ saveId, cancel: z.boolean().optional() })
const saved = z.strictObject({ path: z.string().min(1).max(2048), omitted: z.boolean() })

export const NOTES_SCHEMAS = {
  NotesBegin: begin, NotesStarted: z.union([started, refused]),
  NotesPicture: picture, NotesReceived: z.union([z.strictObject({}), refused]),
  NotesFinish: finish, NotesSaved: z.union([saved, refused]),
} as const

export const NOTES_METHODS = {
  notesBegin: { mode: 'unary', input: 'NotesBegin', result: 'NotesStarted' },
  notesPicture: { mode: 'unary', input: 'NotesPicture', result: 'NotesReceived' },
  notesFinish: { mode: 'unary', input: 'NotesFinish', result: 'NotesSaved' },
} as const satisfies Record<string, MethodSpec>

export type NotesBegin = z.infer<typeof begin>
export type NotesStarted = z.infer<typeof started>
export type NotesPicture = z.infer<typeof picture>
export type NotesFinish = z.infer<typeof finish>
export type NotesSaved = z.infer<typeof saved>
export type NotesRefused = z.infer<typeof refused>
