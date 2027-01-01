/** Board settings in the browser, read field by field from the synced Host Config of the Citer row. */
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { SyncedFields } from '../controller.ts'

/** Board settings as the board reads them; field names are the Host Config fields. */
export interface BoardSettings {
  readonly codeView: 'board' | 'editor'
  readonly boardAutoOpen: boolean
  readonly boardCaptions: boolean
  readonly boardVoice: boolean
  readonly boardSpeed: number
  readonly boardCheckTimeout: 0 | 15 | 30 | 60
  readonly boardMotion: 'full' | 'reduced'
}

const DEFAULTS: BoardSettings = Object.freeze({ codeView: 'board', boardAutoOpen: true, boardCaptions: true, boardVoice: false, boardSpeed: 1, boardMotion: 'full', boardCheckTimeout: 30 })
const FIELDS = ['boardAutoOpen', 'boardCaptions', 'boardVoice', 'boardSpeed', 'boardMotion', 'boardCheckTimeout', 'codeView'] as const

/**
 * Observe the board settings.
 * @param config - synced fields of the Citer row.
 * @returns a snapshot source whose value changes only when a field does.
 */
export function boardSettings(config: SyncedFields): ObservableSnapshot<BoardSettings> {
  let last: BoardSettings = DEFAULTS
  const flag = (name: keyof BoardSettings): boolean => {
    const value = config[name]?.get()
    return typeof value === 'boolean' ? value : DEFAULTS[name] as boolean
  }
  return {
    getSnapshot() {
      const speed = config.boardSpeed?.get()
      const timeout = config.boardCheckTimeout?.get()
      const next: BoardSettings = {
        codeView: config.codeView?.get() === 'editor' ? 'editor' : 'board',
        boardAutoOpen: flag('boardAutoOpen'),
        boardCaptions: flag('boardCaptions'),
        boardVoice: flag('boardVoice'),
        boardCheckTimeout: timeout === 0 || timeout === 15 || timeout === 60 ? timeout : 30,
        boardSpeed: typeof speed === 'number' && speed >= 0.5 && speed <= 2 ? speed : DEFAULTS.boardSpeed,
        boardMotion: config.boardMotion?.get() === 'reduced' ? 'reduced' : 'full',
      }
      if (FIELDS.some(key => next[key] !== last[key])) last = next
      return last
    },
    subscribe(listener) {
      const offs = FIELDS.flatMap(name => { const ref = config[name]; return ref === undefined ? [] : [ref.subscribe(listener)] })
      return () => { for (const off of offs) off() }
    },
  }
}
