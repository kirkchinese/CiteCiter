/** Right-sidebar tab kinds and resource addresses of Citer. */
import { sessionIdSchema } from './protocol.ts'

/** Tab kind of the Citer home page. */
export const HOME_TAB_KIND = 'citeciter'

/** Tab kind of one Topic conversation. */
export const TOPIC_TAB_KIND = 'citeciter-topic'

/** Tab kind of the document reader. */
export const DOC_TAB_KIND = 'citeciter-doc'

/** Resource protocol Citer answers (`dsh-resource://citeciter/...`). */
export const RESOURCE_PROTOCOL = 'citeciter'

const TOPIC_PREFIX = `dsh-resource://${RESOURCE_PROTOCOL}/topic/`

/**
 * Address of one Topic tab.
 * @param topicId - the Topic Session id.
 * @returns `dsh-resource://citeciter/topic/<encoded id>`.
 */
export function topicAddress(topicId: string): string {
  return `${TOPIC_PREFIX}${encodeURIComponent(topicId)}`
}

/**
 * Read the Topic id of a Topic tab address.
 * @param address - any resource address.
 * @returns the validated Topic id, or `undefined` when the address names no Topic.
 */
export function parseTopicAddress(address: string): string | undefined {
  if (!address.startsWith(TOPIC_PREFIX)) return undefined
  const encoded = address.slice(TOPIC_PREFIX.length)
  if (encoded === '' || /[/?#]/u.test(encoded)) return undefined
  let decoded: string
  try {
    decoded = decodeURIComponent(encoded)
  } catch (_malformedEscape: unknown) {
    return undefined
  }
  return sessionIdSchema.safeParse(decoded).success ? decoded : undefined
}

/** Glob the Topic tab type registers for its addresses. */
export const TOPIC_ADDRESS_PATTERN = `${TOPIC_PREFIX}**`
