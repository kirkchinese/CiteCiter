import type { DshParameterSchema } from '../protocol/tool-schemas.ts'

export const CODE_LECTURE_DESCRIPTION = 'Teach the user a code change with the real code on a blackboard or in an editor. Send one part per call: an overview, then one part per logical change, then the effects. You name lines, Citer shows them: code "h3", "h3:39-44" or "src/x.ts:10-30"; look "L42", "L40-L43", "old36" or "L42 `name`". Citer places everything. The result lists accepted beats; resend a rejected beat and those after it, corrected, without part.'

/** Keep validation of beat contents inside the compiler, so rejection is local. */
export function codeLectureParameters(): DshParameterSchema {
  const str = { type: 'string' } as const
  const required = { ...str, required: true } as const
  return {
    part: { type: 'object', additionalProperties: false, description: 'Header only. Put beats OUTSIDE part, last: {"part":{"kind":"change","title":"FIFO"},"beats":[{"code":"h1","look":"old2","state":"old","say":"Last in, first out."},{"look":"L2 `shift`","state":"diff","say":"Now the first job goes first."}]}. Omit part to continue.', properties: {
      kind: { ...required, enum: ['overview', 'change', 'effect'] }, title: required,
      before: { ...str, description: 'Overview only: give both before and after.' }, after: str,
      why: { type: 'object', additionalProperties: false, description: 'Exact quote from a source message.', properties: { quote: required, seq: { type: 'integer', required: true } } },
    } },
    plan: { type: 'array', items: str, description: 'Overview only: titles of changes in teaching order.' },
    effects: { type: 'array', description: 'Top level: {"part":{"kind":"effect","title":"…"},"effects":[{"at":"x.ts:2","name":"x","verdict":"ok","text":"…"}],"beats":[{"say":"…"}]}. One beat per place.', items: { type: 'object', additionalProperties: false, properties: {
      at: { ...required, description: 'path:line' }, name: { ...str, description: 'A name on that line.' }, verdict: { ...required, enum: ['check', 'ok'] }, text: required,
    } } },
    replaceFrom: { ...str, description: 'Redo the current part from this beat id.' },
    beats: { type: 'array', required: true, description: 'Required top-level array, after part / plan / effects. Never nest it in part.', items: { type: 'object', additionalProperties: true, properties: {
      id: str, say: str, code: { ...str, description: 'h1, h1:2-10 or path:2-10. Omit to keep the same sheet.' }, look: { ...str, description: 'old2 in old state; L2 in new; either with diff.' },
      note: { ...str, description: 'Short takeaway; without look, the conclusion.' }, state: { ...str, enum: ['old', 'diff', 'new'] },
      show: { ...str, enum: ['before', 'after', 'plan'], description: 'Overview only.' },
      draw: { type: 'array', items: { type: 'json' }, description: 'Sketch in 480×320: {text,pos:[x,y]} or {shape:"arrow",points:[[x,y],[x,y]]}; color yellow, pink, green, blue, chalk; size ≥24.' },
      pause: { type: 'integer' }, then: { type: 'json', description: '{check:{ask,choices,answer (0-based),explain}}' },
    } } },
  }
}
