/** Only the tab chrome and transcript card need strings before the board page is loaded. */
const en = {
  title: 'Board', titleOf: 'Board · {title}', loading: 'Preparing the board…', failed: 'The board could not open: {message}', untitled: 'Board',
  card: 'Board lecture', cardWriting: 'Writing on the board…', cardSteps: '{scene} · {count} steps',
  cardPartial: '{scene} · {accepted} of {total} steps', cardFailed: 'This part did not pass the check and is not on the board', cardStopped: 'Stopped', cardPlay: 'Play on the board',
}
const zh: Record<keyof typeof en, string> = {
  title: '黑板', titleOf: '黑板 · {title}', loading: '正在准备黑板…', failed: '黑板无法打开：{message}', untitled: '板书',
  card: '黑板讲解', cardWriting: '正在板书…', cardSteps: '{scene} · {count} 步',
  cardPartial: '{scene} · {accepted}/{total} 步', cardFailed: '这一段没通过检查，没有上黑板', cardStopped: '已停止', cardPlay: '在黑板上播放',
}

export const dictionaries = { en, zh }
export const BOARD_LOCALE = 'citeciterBoard'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap { citeciterBoard: keyof typeof en }
}
