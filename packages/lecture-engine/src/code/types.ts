/**
 * Code lectures: one lecture about real source code, shown on the blackboard or in an editor. The model names lines and
 * never types them. A resolver of the host app turns each reference into the real lines, and the compiler turns each
 * beat into an ordinary board beat plus a {@link CodeShot}, the complete state an editor needs at that beat. Both views
 * therefore share one timeline, one narration and one log record.
 */
import type { CheckSpec, ElementSpec, Id } from '../protocol/types.ts'

/** Classes of highlighted code. A token stores the index; the palettes belong to the views. */
export const TOKEN_CLASSES = [
  'plain', 'keyword', 'control', 'string', 'number', 'comment', 'function', 'type', 'variable', 'property', 'constant',
  'operator', 'tag', 'attribute', 'regexp', 'escape',
] as const
export type TokenClass = typeof TOKEN_CLASSES[number]

export type CodeSide = 'old' | 'new'
/** What a view shows of a change: the code before it, both, or the code after it. */
export type CodeState = 'old' | 'diff' | 'new'

/** One row of a file in unified order. Context rows carry both numbers when the file has two sides. */
export interface CodeLine {
  readonly kind: 'context' | 'add' | 'remove'
  readonly old?: number | undefined
  readonly new?: number | undefined
  readonly text: string
  /** Runs `[length, class, length, class, …]` in UTF-16 units, covering the text; absent for plain text. */
  readonly tokens?: readonly number[] | undefined
  /** Changed characters of a replaced row as `[from, to)`. */
  readonly marks?: readonly (readonly [from: number, to: number])[] | undefined
}

// ---------------------------------------------------------------- what the model sends

/** Starts a part. It precedes `beats`, so the live view knows the part before its first beat. */
export interface CodePartSpec {
  readonly kind: 'overview' | 'change' | 'effect'
  readonly title: string
  /** Overview: what happened before the change, and what happens now. */
  readonly before?: string
  readonly after?: string
  /** The sentence of the source conversation that gives the reason, copied, and where it stands. */
  readonly why?: { readonly quote: string; readonly seq: number }
}

/** A place outside the change that calls it, reads the same data or relies on the old behavior. */
export interface CodeEffectSpec {
  /** `path:line` */
  readonly at: string
  /** A name that stands on that line. */
  readonly name?: string
  /** `check`: may need a change or a test. `ok`: looked at, fine as it is. */
  readonly verdict: 'check' | 'ok'
  readonly text: string
}

export interface CodeBeatSpec {
  readonly id?: Id
  readonly say?: string
  /** Code on show from this beat on: `h3`, `h3:39-44` or `src/sync.ts:35-48`. Omitted: unchanged. */
  readonly code?: string
  /** The line being talked about: `L42`, `L40-L43`, `old36`, or one with visible text, ``L42 `latestId` ``. */
  readonly look?: string
  /** The one thing to remember about that line; without `look`, the conclusion of the part. */
  readonly note?: string
  readonly state?: CodeState
  /** Overview: which half the beat is about. */
  readonly show?: 'before' | 'after' | 'plan'
  /** A small sketch in a 480×320 area: board elements placed with `pos` or `points` in these units. */
  readonly draw?: readonly ElementSpec[]
  readonly pause?: number
  readonly then?: { readonly check: CheckSpec }
}

/** Arguments of `code_lecture`: one part per call. */
export interface CodeLectureArgs {
  /** Starts a part; omit to continue the current one. */
  readonly part?: CodePartSpec
  /** With the overview: the titles of the changes in teaching order. */
  readonly plan?: readonly string[]
  /** With the effect part. */
  readonly effects?: readonly CodeEffectSpec[]
  readonly replaceFrom?: Id
  readonly beats: readonly CodeBeatSpec[]
}

// ---------------------------------------------------------------- what the host app resolves

/** A parsed `code` reference. */
export interface CodeRef {
  readonly hunk?: string
  readonly path?: string
  readonly from?: number
  readonly to?: number
}

/** The real rows of one reference. */
export interface CodeSlice {
  /** Key of the file in the material. */
  readonly file: string
  readonly path: string
  readonly lang: string
  readonly hunk?: string
  readonly rows: readonly CodeLine[]
}

/** A part header whose claims the host app has checked. */
export interface CodeHeader {
  readonly part?: CodePartSpec
  readonly reason?: CodeReason
  readonly plan?: readonly string[]
  readonly effects?: readonly CodeEffect[]
  /** Effects that did not verify, by index in the sent `effects`; the part keeps the others. */
  readonly left?: readonly { readonly index: number; readonly reason: string }[]
}

/** The reason of a change. `quoted` is true only when the text stands in the named message. */
export interface CodeReason {
  readonly text: string
  readonly seq?: number | undefined
  readonly quoted: boolean
}

/** An effect whose file and line exist, and whose line contains `name` when one was given. */
export interface CodeEffect {
  readonly file: string
  readonly path: string
  readonly line: number
  readonly name?: string | undefined
  readonly verdict: 'check' | 'ok'
  readonly text: string
}

/** Supplies real code. Reading is asynchronous, compiling is not: await `prepare` and `need` before the beat. */
export interface CodeSource {
  /** Resolve a bare file name only when it names exactly one change and one hunk. Otherwise say which to choose. */
  match?(path: string): CodeRef | string
  /** Check a header and load the files it names. A string refuses the part and is the message for the model. */
  prepare(header: Pick<CodeLectureArgs, 'part' | 'plan' | 'effects'>): Promise<CodeHeader | string>
  /** Load the file of a path reference; `undefined` when everything is at hand. */
  need(ref: CodeRef): Promise<void> | undefined
  /** Rows of a loaded reference. A string is the message for the model. */
  slice(ref: CodeRef): CodeSlice | string
}

// ---------------------------------------------------------------- what the views read

/** On a compiled scene (`SceneSpec.code`). */
export interface CodeScene {
  readonly kind: CodePartSpec['kind']
  /** Number of a change, counted over the lecture. */
  readonly n?: number | undefined
  readonly before?: string | undefined
  readonly after?: string | undefined
  readonly reason?: CodeReason | undefined
  readonly plan?: readonly string[] | undefined
  readonly effects?: readonly CodeEffect[] | undefined
}

export interface CodeLook {
  readonly side: CodeSide
  readonly from: number
  readonly to: number
  /** Characters `[from, to)` of a single line. */
  readonly cols?: readonly [from: number, to: number] | undefined
}

/** On a compiled beat (`BeatSpec.code`): everything on show at that beat, never relative to an earlier one. */
export interface CodeShot {
  readonly file: string
  readonly hunk?: string | undefined
  /** Numbering of `from` and `to`: the new file, or the old one when nothing of it is left. */
  readonly side: CodeSide
  readonly from: number
  readonly to: number
  readonly state: CodeState
  readonly look?: CodeLook | undefined
  readonly note?: string | undefined
  /** The sketch area shows something at the end of this beat. */
  readonly sketch?: true | undefined
}

/** One row of the list of parts, in lecture order. */
export interface CodePartRow {
  readonly kind: CodePartSpec['kind']
  readonly n?: number | undefined
  readonly title: string
  /** Index of its scene in the timeline; absent while the part is only planned. */
  readonly scene?: number | undefined
  readonly state: 'planned' | 'writing' | 'ready'
  /** First code it shows. Only a multi-line location needs an inclusive end in the outline. */
  readonly place?: { readonly file: string; readonly line: number; readonly to?: number; readonly side?: CodeSide } | undefined
  readonly reason?: CodeReason | undefined
}

/** The outline of a code lecture, for the lists next to either view. */
export interface CodeOutline {
  /** What the overview part says about before and after, as soon as its header is known. */
  readonly overview?: { readonly before?: string | undefined; readonly after?: string | undefined } | undefined
  readonly parts: readonly CodePartRow[]
  readonly effects: readonly CodeEffect[]
}
