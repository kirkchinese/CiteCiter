/** Citer's UI dictionary. The compiler checks that both baseline languages carry every key. */
import type {} from '@deepseek-ai/dsh-client-locale/client'

/** Dictionary namespace of every Citer string. */
export const LOCALE_NAMESPACE = 'citeciter'

const en = {
  'home.title': 'Citer',
  'home.guide': 'Topics of this conversation',
  'home.loading': 'Loading Topics…',
  'home.empty': 'No Topics in this conversation yet.',
  'home.archived': 'Archived',
  'home.failed': 'Topics could not be loaded: {message}',
} as const

/** Key of a Citer string. */
export type CiteciterKey = keyof typeof en

const zh: Record<CiteciterKey, string> = {
  'home.title': 'Citer',
  'home.guide': '当前对话的话题',
  'home.loading': '正在加载话题…',
  'home.empty': '这个对话还没有话题。',
  'home.archived': '已归档',
  'home.failed': '无法加载话题：{message}',
}

/** Dictionaries passed to `ctx.locale.register`. */
export const DICTIONARIES = { en, zh }

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    citeciter: CiteciterKey
  }
}
