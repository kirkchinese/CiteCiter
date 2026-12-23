/** Treat generated questions as untrusted text, never Markdown, a command or an action descriptor. */
export function questionsOf(code: string): string[] {
  if (code.length > 2048) return []
  const questions = new Set<string>()
  for (const line of code.split(/\r?\n/u)) {
    const text = line.trim().replace(/^(?:[-*•]|\d{1,2}[.)、])\s+/u, '')
    if (!text || [...text].length > 80 || /^(?:\/|!|>|#)|[\p{Cc}\p{Cf}]|```|~~~|<\/?[a-z][^>]*>|\]\(|\*\*|https?:\/\//iu.test(text)) continue
    questions.add(text)
    if (questions.size === 3) break
  }
  return questions.size >= 2 ? [...questions] : []
}
