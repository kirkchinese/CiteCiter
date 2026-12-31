/**
 * Host configuration of the Citer row (see `cordis.patch.yml`). Every user-facing field is volatile, so a settings
 * edit reaches the running Host without reloading the plugin, which would dispose every resident Topic. The settings
 * page writes these exact field names; the browser reads the volatile ones from the synced configuration.
 */
import { join } from 'node:path'
import type { Volatile } from '@deepseek-ai/cordis'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import z from '@deepseek-ai/schemastery'

/** One selection preset of the Ask menu. */
export interface Preset {
  /** Stable identity, also the `deliver` preset id. */
  readonly id: string
  /** Menu label. */
  readonly label: string
  /** Instruction placed after the quote. */
  readonly prompt: string
  /** `draft` seeds the Topic composer; `send` delivers at once (product rule 1). */
  readonly delivery: 'draft' | 'send'
}

/** Validated row configuration. */
export interface Config {
  /**
   * Citer's data root, `$DSH_HOME/citeciter/v1` unless configured. Citer owns everything below it. The default lives
   * in the schema, not in the bundle patch: a profile row replaces the bundle's `config` wholesale, so settings saved
   * by an earlier Citer would drop it.
   */
  readonly root: string
  /** Model of new Topics as `<provider>/<model>`; empty follows the source composer's model (product rule 9). */
  readonly topicModel: Volatile<string>
  /** Reasoning effort of new Topics; `inherit` keeps the one their model comes with (product rule 9). */
  readonly topicEffort: Volatile<'inherit' | 'low' | 'high'>
  /** Permission of new Topics: the source's (product rule 8), or read-only. */
  readonly topicPermission: Volatile<'read-only' | 'inherit'>
  /** Ask menu presets; unset until the user edits them (the browser shows its localized defaults meanwhile). */
  readonly presets: Volatile<Preset[] | undefined>
  /** Open the board split above the Topic when a lecture starts. */
  readonly boardAutoOpen: Volatile<boolean>
  /** Show narration captions on the board. */
  readonly boardCaptions: Volatile<boolean>
  /** Speak the narration (billed per character, product rule 16). */
  readonly boardVoice: Volatile<boolean>
  /** Playback speed of the board, 0.5 to 2. */
  readonly boardSpeed: Volatile<number>
  /** Board motion: full animation, or fades and cuts. */
  readonly boardMotion: Volatile<'full' | 'reduced'>
  /** Seconds before playback continues past an unanswered check; zero waits indefinitely. */
  readonly boardCheckTimeout: Volatile<0 | 15 | 30 | 60>
  /** Absolute path of the folder with the user's notes. Empty means disconnected. */
  readonly obsidianVault: Volatile<string>
  readonly notesEnabled: Volatile<boolean>
  readonly notesFolder: Volatile<string>
  /** Local teacher markers (product rule 3). */
  readonly teacherMarkers: Volatile<boolean>
  /** Workspace context on explicit Topic messages only; individual comparisons are always on demand. */
  readonly workspaceChanges: Volatile<'off' | 'files' | 'diffs'>
  /** Suggest follow-ups in this answer, without another model request. */
  readonly followUps: Volatile<boolean>
  /** Overrides for checks and lecture length are logged on change, never in the system prefix. */
  readonly questions: Volatile<'focus' | 'often' | 'few' | 'none'>
  readonly lectureLength: Volatile<'normal' | 'short' | 'long'>
  readonly profileUpdates: Volatile<boolean>
  readonly askTarget: Volatile<'recent' | 'new'>
  readonly boardPlacement: Volatile<'auto' | 'float'>
  readonly codeView: Volatile<'board' | 'editor'>
  readonly entries: Volatile<{ selection: boolean; teach?: boolean; reply: boolean; header: boolean; panel: boolean; file: boolean; changes: boolean }>
  /** How long a Topic stays resident after its last tab closed and no turn runs; 0 releases it at once (rule 26). */
  readonly residencyGraceMs: Volatile<number>
}

const preset = z.object({
  id: z.string().pattern(/^[a-z][a-z0-9-]{0,63}$/u).required(),
  label: z.string().min(1).max(40).required(),
  prompt: z.string().max(2000).default(''),
  delivery: z.union(['draft', 'send'] as const).default('draft'),
})

/** Loader schema of the Citer row; the volatile fields arrive as live references. */
export const Config = z.object({
  root: z.string().default(dshHomePath('citeciter', 'v1'))
    .description('Citer data root; Topic logs live in its topics folder.'),
  topicModel: z.string().default('').volatile().description('Model of new Topics as provider/model; empty follows the source.'),
  topicEffort: z.union(['inherit', 'low', 'high'] as const).default('inherit').volatile()
    .description('Reasoning effort of new Topics where their model offers it; inherit follows the main conversation.'),
  topicPermission: z.union(['read-only', 'inherit'] as const).default('inherit').volatile()
    .description('Permission of new Topics: inherit takes it from the source conversation.'),
  presets: z.array(preset).volatile().description('Ask menu presets.'),
  boardAutoOpen: z.boolean().default(true).volatile().description('Open the board when a lecture starts.'),
  boardCaptions: z.boolean().default(true).volatile().description('Show narration captions.'),
  boardVoice: z.boolean().default(false).volatile().description('Speak the narration.'),
  boardSpeed: z.number().min(0.5).max(2).step(0.25).default(1).volatile().description('Board playback speed.'),
  boardMotion: z.union(['full', 'reduced'] as const).default('full').volatile().description('Board motion.'),
  boardCheckTimeout: z.union([0, 15, 30, 60] as const).default(30).volatile().description('Seconds before continuing past an unanswered question; 0 waits.'),
  obsidianVault: z.string().max(1024).pattern(/^[^\r\n\u0000]*$/u).default('').volatile().description('Obsidian vault with your notes; empty disconnects it.'),
  notesEnabled: z.boolean().default(false).volatile().description('Allow saving notes to Obsidian on click.'),
  notesFolder: z.string().min(1).max(200).default('Citer').volatile().description('Relative notes folder in the Obsidian vault.'),
  teacherMarkers: z.boolean().default(false).volatile().description('Mark reviewable evidence in source conversations.'),
  workspaceChanges: z.union(['off', 'files', 'diffs'] as const).default('files').volatile().description('Include changed files or bounded diffs at Topic submission.'),
  followUps: z.boolean().default(false).volatile().description('Suggest follow-up questions at the end of Topic answers.'),
  questions: z.union(['focus', 'often', 'few', 'none'] as const).default('focus').volatile().description('How often to ask the learner questions.'),
  lectureLength: z.union(['normal', 'short', 'long'] as const).default('normal').volatile().description('Preferred lecture length.'),
  profileUpdates: z.boolean().default(true).volatile().description('Allow model updates to learning notes in user-started Topic turns.'),
  askTarget: z.union(['recent', 'new'] as const).default('recent').volatile().description('Ask in the recent Topic or always start a new one.'),
  boardPlacement: z.union(['auto', 'float'] as const).default('auto').volatile().description('Where to open a board.'),
  codeView: z.union(['board', 'editor'] as const).default('board').volatile().description('Initial view of code lectures.'),
  entries: z.object({
    selection: z.boolean().default(true), teach: z.boolean().description('Unset follows selection.'), reply: z.boolean().default(true), header: z.boolean().default(true),
    panel: z.boolean().default(true), file: z.boolean().default(true), changes: z.boolean().default(true),
  }).default({ selection: true, reply: true, header: true, panel: true, file: true, changes: true }).volatile().description('Visible Citer entry points.'),
  residencyGraceMs: z.natural().default(60_000).volatile()
    .description('Milliseconds a Topic stays resident after its last tab closed.'),
})

/**
 * Root of the private Topic JSONL backend.
 * @param root - Citer's data root.
 * @returns `<root>/topics`.
 */
export function topicsRoot(root: string): string {
  return join(root, 'topics')
}

/**
 * Parse the `topicModel` setting.
 * @param value - `<provider>/<model>`, or empty.
 * @returns the selection, or `undefined` when empty or malformed.
 */
export function parseTopicModel(value: string): { provider: string; model: string } | undefined {
  const slash = value.indexOf('/')
  if (slash <= 0 || slash === value.length - 1) return undefined
  return { provider: value.slice(0, slash).trim(), model: value.slice(slash + 1).trim() }
}
