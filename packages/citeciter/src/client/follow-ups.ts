/** Only the protocol fence is special. Ordinary code, including examples containing nested backticks, stays intact. */
export const FOLLOW_UPS = 'citer-next'

/** Strip Citer-only suggestions before quoting, also handling an interrupted answer with no closing fence. */
export function withoutFollowUps(text: string): string {
  if (!/citer-next/iu.test(text)) return text
  let fence: string | undefined
  let hidden = false
  const out: string[] = []
  for (const line of text.split(/(?<=\n)/u)) {
    const match = /^(?: {0,3}>[ \t]?)* {0,3}(`{3,}|~{3,})([^\r\n]*)/u.exec(line)
    if (!match) {
      if (!hidden) out.push(line)
      continue
    }
    const token = match[1]!
    const info = match[2]!.trim()
    if (fence === undefined) {
      fence = token
      hidden = /^citer-next(?:[^\w-]|$)/iu.test(info)
    } else if (!info && token.startsWith(fence)) {
      fence = undefined
      if (hidden) { hidden = false; continue }
    }
    if (!hidden) out.push(line)
  }
  const clean = out.join('')
  return clean === text ? text : clean.trimEnd()
}
