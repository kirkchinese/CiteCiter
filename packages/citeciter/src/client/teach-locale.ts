/** The request of the board button and what its click says afterwards, loaded with the click (`teach.ts`). */
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'

const en = {
  'teach.prompt': 'Teach me this passage on the blackboard, then quiz me with one question.',
  'teach.promptNoQuiz': 'Teach me this passage on the blackboard.',
  'teach.running': 'Not sent: this Topic is still answering. Your request waits in its composer; send it when the answer is done.',
  'teach.unavailable': 'Not sent: the model is unavailable. Your request waits in the composer; choose a model and send it.',
  'teach.unsure': 'No confirmation from DSH. Check the Topic for your message before you try again.',
} as const

const zh: Record<keyof typeof en, string> = {
  'teach.prompt': '用黑板把这段讲明白，讲完考我一题。',
  'teach.promptNoQuiz': '用黑板把这段讲明白。',
  'teach.running': '没有发送：这个 Topic 还在回答。要讲的内容已放进输入框，等它答完再发。',
  'teach.unavailable': '没有发送：模型不可用。要讲的内容已放进输入框，选好模型再发。',
  'teach.unsure': '没有收到确认。先看看 Topic 里有没有这条消息，没有再点一次。',
}

export const dictionaries = { en, zh }

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap { citeciterTeach: keyof typeof en }
}
