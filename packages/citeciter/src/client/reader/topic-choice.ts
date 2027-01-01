/** Which Topics the reader's Topic menu offers and which link it may still use. Pure, so tests can read the rules. */
import type { TopicSummary } from '../../shared/protocol.ts'
import { topicTitle } from '../topic/title.ts'

/** Rows the menu shows at most; older Topics stay reachable from the Topic list. */
const SHOWN = 8

/**
 * A Topic a document can belong to: live and no code lecture, whose material is frozen to one turn of code. Archived
 * ones are left out, because the tab bar hides them and a run there would go unseen.
 */
export function offered(row: TopicSummary): boolean {
  return !row.archived && !row.deletionPending && !row.code
}

/**
 * Topics a document can belong to, most recently used first, the current one always among them.
 * @param rows - the source's Topic rows.
 * @param current - the Topic the reader belongs to now.
 * @param untitled - the word for a Topic without a title.
 */
export function topicChoices(rows: readonly TopicSummary[], current: string | undefined, untitled: string): { topicId: string; title: string }[] {
  const live = rows.filter(offered).sort((a, b) => (b.usedAt ?? b.updatedAt) - (a.usedAt ?? a.updatedAt))
  const shown = live.slice(0, SHOWN)
  const own = live.find(row => row.topicId === current)
  if (own && !shown.includes(own)) shown[SHOWN - 1] = own
  return shown.map(row => ({ topicId: row.topicId, title: topicTitle(row, untitled) }))
}

/** Why the reader no longer writes into the Topic it was linked to. */
export type LinkLoss = 'deleted' | 'archived'

/**
 * The link the reader may use now. A deleted or archived Topic gives way at once to the Host's choice, so no click
 * fails or spends tokens where the tab bar shows nothing; an archived link comes back when the Topic is restored.
 * A link the loaded list does not know yet (a Topic a run just created) gives way quietly until its row arrives.
 * @param rows - the source's Topic rows.
 * @param loaded - whether the rows are the Host's list, not the empty list before its first frame.
 * @param link - the user's or model's link (`new` for a new Topic), if any.
 * @param deleted - the linked Topic was deleted while this window followed the list (`TopicLinks.lost`).
 */
export function linkedTopic(rows: readonly TopicSummary[], loaded: boolean, link: string | undefined, deleted: boolean): { link: string | undefined; loss?: LinkLoss } {
  if (deleted) return { link: undefined, loss: 'deleted' }
  if (link === undefined || link === 'new' || !loaded) return { link }
  const row = rows.find(item => item.topicId === link)
  if (!row) return { link: undefined }
  if (row.deletionPending) return { link: undefined, loss: 'deleted' }
  if (row.archived) return { link: undefined, loss: 'archived' }
  return offered(row) ? { link } : { link: undefined }
}

/**
 * Whether an accepted start links the reader to the run's Topic. A run of another conversation (found writing this
 * kind and edition) only shows its marks: linking its Topic would send every later question of this source there.
 */
export function linksRun(result: { topicId: string; elsewhere?: true | undefined; set?: { origin?: { sourceId: string } | undefined } | undefined },
  sourceId: string): boolean {
  return result.elsewhere !== true && (result.set?.origin?.sourceId ?? sourceId) === sourceId
}
