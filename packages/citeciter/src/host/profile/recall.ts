/** Point-level adaptation of DSH-Recollect's bounded recall (kirkchinese, MIT). */
import { pointsOf } from '../../shared/profile-points.ts'
import { spanHash } from '../evidence.ts'
import { BM25 } from './bm25.ts'

export interface Receipt { name: string; id: string; version: string }
export interface Recall { text: string; points: Receipt[] }
interface Match extends Receipt { title: string; row: string }

/** Characters of one recall note: it comes with every message whose words match, so its size is paid each time. */
const RECALL_CHARS = 2048

/** One instance per profile, never per Topic. The file is replaced as a unit, including deletions. */
export class RecallIndex {
  readonly #index = new BM25<Match>()
  readonly #keys = new Map<string, string[]>()

  replace(name: string, title: string, body: string) {
    for (const key of this.#keys.get(name) ?? []) this.#index.remove(key)
    this.#keys.delete(name)
    if (!body) return
    const rows = body.split(/\r?\n/u)
    const keys = []
    for (const { id, line, state, text } of pointsOf(body)) {
      if (state === 'answers' || id.length !== 8) continue
      const row = rows[line]!
      const key = `${name}:${id}`
      this.#index.add(key, title, text, { name, id, title, row, version: spanHash(row) })
      keys.push(key)
    }
    this.#keys.set(name, keys)
  }

  /** The best matches that fit; a match left out for size names its subject, which citer_profile reads whole. */
  select(query: string, visible: (item: Receipt) => boolean = () => false): Recall | undefined {
    const subjects = new Set<string>()
    const more = new Set<string>()
    const points: Receipt[] = []
    let text = 'citeciter-recall: learner notes that match this message.'
    for (const item of this.#index.rank(query)) {
      const { name, id, version } = item
      if (visible(item)) continue
      if (points.length === 8 || (!subjects.has(name) && subjects.size >= 3)) { if (more.size < 3) more.add(item.title); continue }
      const line = `\n${JSON.stringify(item.title)}: ${item.row} (version: ${version})`
      if ((text + line).length > RECALL_CHARS) { if (more.size < 3) more.add(item.title); continue }
      subjects.add(name)
      points.push({ name, id, version })
      text += line
    }
    if (!points.length) return undefined
    const titles = [...more]
    return { text: titles.length ? `${text}\nMore points match: ${titles.map(title => `citer_profile({"action":"read","subject":${JSON.stringify(title)}})`).join(', ')}.` : text, points }
  }
}
