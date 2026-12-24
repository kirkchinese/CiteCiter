/**
 * What the board page hands the two code surfaces: the editor view and the list of parts beside the blackboard. Both
 * are plain React without DSH services, because the second screen shows them too.
 */
import type { CodeOutline, CodeShot, CodeSide } from '@citeciter/lecture-engine'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { CodeFileBody, CodeMaterial } from '../../shared/code.ts'
import type {} from './locale.ts'

/** The moment on show. It changes per beat; the spoken part moves separately, so karaoke never re-renders code. */
export interface CodeMoment {
  /** Index into `outline.parts`. */
  readonly part: number
  /** Global beat index, the key of everything that moves with a beat. */
  readonly beat: number
  /** Narration of the beat; the card shows it as its text. */
  readonly text: string
  /** Absent in the overview. */
  readonly shot?: CodeShot | undefined
}

/** Identifies lines in the frozen version, including the former path and numbering for old lines. */
export interface CodeQuote {
  readonly path: string
  readonly side: CodeSide
  readonly line: number
  readonly to?: number
  readonly code: string
}

/** Verbs that exist only inside DSH are optional: the second screen shows no control for them. */
export interface CodeActions {
  /** Pause and jump to the first beat of a part. */
  seekPart(part: number): void
  /** Put a quote of these lines into the Topic composer; never sends. */
  ask?(quote: CodeQuote): void
  openFile?(path: string, line: number): void
  /** Show the message of the source conversation that gives the reason. */
  openReason?(seq: number): void
  /** Put a quote of the lecture's conclusions into the main conversation's composer; never sends. */
  sendBack?(): void
}

export interface CodeSurfaceProps {
  readonly material: CodeMaterial
  readonly outline: CodeOutline
  readonly moment: CodeMoment | null
  readonly actions: CodeActions
  readonly t: TranslateNS<'citeciterCode'>
}

export interface CodeEditorProps extends CodeSurfaceProps {
  /** Rows of one file; the caller caches and retries. */
  file(key: string): Promise<CodeFileBody>
  readonly playing: boolean
  readonly motion: 'full' | 'reduced'
  /** Spoken share of the narration, 0–1. */
  readonly spoken: { subscribe(listener: () => void): () => void; getSnapshot(): number }
  /** Pause when the user starts to look around, and return to the lecture. */
  pause(): void
  resume(): void
  /** Draw on a fresh canvas in device pixels. Report the cropped width/height ratio independently of the canvas size. */
  attachSketch(canvas: HTMLCanvasElement, width: number, height: number, options?: {
    readonly transparent: boolean
    readonly resize: (aspect: number) => void
  }): () => void
}
