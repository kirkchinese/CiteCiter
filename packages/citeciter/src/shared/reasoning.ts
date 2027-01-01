/** DSH's optional reasoning translation inside a Topic: one fragment of a Topic's thinking, as the bundle's browser part asks for it. */
import { z } from 'zod'
import { sessionIdSchema } from './ids.ts'
import type { MethodSpec } from './remote-spec.ts'

/** Language and provider names are short codes; the translator checks them and the text length itself. */
const code = z.string().min(1).max(64)

const translate = z.strictObject({
  topicId: sessionIdSchema,
  text: z.string().max(200_000),
  provider: code.optional(),
  targetLanguage: code,
  sourceLanguage: code.optional(),
})
const translated = z.strictObject({ text: z.string() })

export const REASONING_SCHEMAS = { TranslateReasoningInput: translate, TranslateReasoningResult: translated } as const

/** Same meaning as the bundle's `cotTranslation.translate`, for a Topic that is open. */
export const REASONING_METHODS = {
  translateReasoning: { mode: 'unary', input: 'TranslateReasoningInput', result: 'TranslateReasoningResult' },
} as const satisfies Record<string, MethodSpec>

export type TranslateReasoningInput = z.infer<typeof translate>
export type TranslateReasoningResult = z.infer<typeof translated>
