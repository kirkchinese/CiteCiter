/*!
 * TypeScript port of kirkchinese/DSH-Recollect 0.6.0 lib/bm25.js (BM25F and Porter 1980).
 * MIT License, Copyright (c) 2026 DSH-Recollect contributors
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
const K1 = 1.2, B = 0.75
const STOP = new Set(`a an and are as at be been but by for from had has have in into is it its of on or our that the their them there these this those to was were will with you your
what why where who when how which can could would should does do did i we me my they not no if so please explain help understand about want still using use like more show need again just some now make get give one know example examples something difference problem issue
write read make calculate compare tell say find
什么 怎么 么样 如何 这个 那个 这些 那些 一下 一个 可以 没有 为什 么是 是什 我是 我想 我们 你们 能不 不能 可能 请问 帮我 看看 给我 讲讲 解释 还是 不是 是不 时候 因为 所以 知道 理解 明白 觉得 想要 需要 问题 例子 举例 区别 这里 这样 有什 有点 里面 之间 的是 是否 出来 到底 还有 关于 现在 再说 计算`.split(/\s+/u))
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
const words = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+|[\p{L}\p{N}]+/gu

function consonant(word: string, i: number): boolean {
  const c = word[i]!
  return !'aeiou'.includes(c) && (c !== 'y' || i === 0 || !consonant(word, i - 1))
}
function measure(word: string): number {
  let count = 0, vowel = false
  for (let i = 0; i < word.length; i++) {
    if (!consonant(word, i)) vowel = true
    else if (vowel) { count++; vowel = false }
  }
  return count
}
function hasVowel(word: string): boolean {
  for (let i = 0; i < word.length; i++) if (!consonant(word, i)) return true
  return false
}
function cvc(word: string): boolean {
  const n = word.length
  return n >= 3 && consonant(word, n - 1) && !consonant(word, n - 2) && consonant(word, n - 3) && !'wxy'.includes(word[n - 1]!)
}
const replacements = [
  { ational: 'ate', tional: 'tion', enci: 'ence', anci: 'ance', izer: 'ize', abli: 'able', alli: 'al', entli: 'ent', eli: 'e', ousli: 'ous', ization: 'ize', ation: 'ate', ator: 'ate', alism: 'al', iveness: 'ive', fulness: 'ful', ousness: 'ous', aliti: 'al', iviti: 'ive', biliti: 'ble' },
  { icate: 'ic', ative: '', alize: 'al', iciti: 'ic', ical: 'ic', ful: '', ness: '' },
].map(rules => Object.entries(rules).sort(([a], [b]) => b.length - a.length))

function stem(input: string): string {
  let w = input.toLowerCase()
  if (!/^[a-z]+$/u.test(w) || w.length < 3 || w.length > 64) return w
  if (w.endsWith('sses') || w.endsWith('ies')) w = w.slice(0, -2)
  else if (!w.endsWith('ss') && w.endsWith('s')) w = w.slice(0, -1)
  if (w.endsWith('eed')) {
    const base = w.slice(0, -3)
    if (measure(base) > 0) w = base + 'ee'
  } else for (const suffix of ['ed', 'ing']) {
    if (!w.endsWith(suffix) || !hasVowel(w.slice(0, -suffix.length))) continue
    w = w.slice(0, -suffix.length)
    if (/(at|bl|iz)$/u.test(w)) w += 'e'
    else if (/([^aeiouylsz])\1$/u.test(w)) w = w.slice(0, -1)
    else if (measure(w) === 1 && cvc(w)) w += 'e'
    break
  }
  if (w.endsWith('y') && hasVowel(w.slice(0, -1))) w = w.slice(0, -1) + 'i'
  for (const rules of replacements) {
    for (const [suffix, replacement] of rules) {
      if (!w.endsWith(suffix)) continue
      const base = w.slice(0, -suffix.length)
      if (measure(base) > 0) w = base + replacement
      break
    }
  }
  for (const suffix of ['ement', 'ance', 'ence', 'able', 'ible', 'ment', 'ant', 'ent', 'ism', 'ate', 'iti', 'ous', 'ive', 'ize', 'al', 'er', 'ic', 'ou', 'ion']) {
    if (!w.endsWith(suffix)) continue
    const base = w.slice(0, -suffix.length)
    if (measure(base) > 1 && (suffix !== 'ion' || /[st]$/u.test(base))) w = base
    break
  }
  if (w.endsWith('e')) {
    const base = w.slice(0, -1)
    if (measure(base) > 1 || measure(base) === 1 && !cvc(base)) w = base
  }
  if (w.endsWith('ll') && measure(w) > 1) w = w.slice(0, -1)
  return w
}

/** Keep both camelCase and its parts. Split mixed-script phrases before word matching. */
export function tokenize(text: string): string[] {
  const source = text.normalize('NFKC').replace(/c\+\+/giu, ' cpp ').replace(/c#/giu, ' csharp ').replace(/\.net\b/giu, ' dotnet ')
    .normalize('NFD').replace(/\p{M}/gu, '').replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+)/gu, ' $1 ')
  const result: string[] = []
  for (const [raw] of source.matchAll(words)) {
    if (cjk.test(raw)) {
      const chars = Array.from(raw)
      for (let i = 1; i < chars.length; i++) {
        const term = chars[i - 1]! + chars[i]!
        if (!STOP.has(term)) result.push(term)
      }
    } else {
      const pieces = raw.replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
        .replace(/(\p{L})(\p{N})|(\p{N})(\p{L})/gu, '$1$3 $2$4').split(' ')
      if (pieces.length > 1) pieces.push(raw)
      for (const piece of pieces) if (piece.length > 1 && !/^\d+$/u.test(piece) && !STOP.has(piece.toLowerCase())) result.push(stem(piece))
    }
  }
  return result
}

const weights = { title: 3, body: 1 }
const fields = ['title', 'body'] as const
type Field = keyof typeof weights
type Terms = Record<Field, string[]>
type Posting = Partial<Record<Field, number>>

export function clipQuery(text: string): string {
  return text.length <= 4096 ? text : `${text.slice(0, 2048)} ${text.slice(-2048)}`
}

/** Two fields per point. Updates touch only postings belonging to the changed file. */
export class BM25<T> {
  readonly #docs = new Map<string, { terms: Terms; value: T }>()
  readonly #postings = new Map<string, Map<string, Posting>>()
  readonly #lengths = { title: 0, body: 0 }
  readonly #populated = { title: 0, body: 0 }

  remove(key: string) {
    const doc = this.#docs.get(key)
    if (!doc) return
    for (const field of fields) {
      const terms = doc.terms[field]
      this.#lengths[field] -= terms.length
      if (terms.length) this.#populated[field]--
      for (const term of terms) {
        const posting = this.#postings.get(term)
        if (posting?.delete(key) && !posting.size) this.#postings.delete(term)
      }
    }
    this.#docs.delete(key)
  }

  add(key: string, title: string, body: string, value: T) {
    this.remove(key)
    const terms = { title: tokenize(title), body: tokenize(body) }
    for (const field of fields) {
      this.#lengths[field] += terms[field].length
      if (terms[field].length) this.#populated[field]++
      for (const term of terms[field]) {
        let posting = this.#postings.get(term)
        if (!posting) this.#postings.set(term, posting = new Map())
        const record = posting.get(key) ?? {}
        record[field] = (record[field] ?? 0) + 1
        posting.set(key, record)
      }
    }
    this.#docs.set(key, { terms, value })
  }

  rank(query: string, limit = 32): T[] {
    const count = this.#docs.size
    if (!count) return []
    const clipped = clipQuery(query)
    const terms = [...new Set(tokenize(clipped))].filter(term => this.#postings.has(term))
    if (terms.length > 64) terms.splice(32, terms.length - 64)
    const scores = new Map<string, number>()
    const eligible = new Set<string>()
    const idf = (frequency: number) => Math.log((count + 1) / (frequency + 0.5))
    const floor = 0.68 * idf(1)
    for (const term of terms) {
      const posting = this.#postings.get(term)!
      const rarity = idf(posting.size)
      for (const [key, frequencies] of posting) {
        // One common non-title term cannot carry a match. Query terms are distinct.
        if (frequencies.title || scores.has(key) || posting.size <= Math.max(1, count / 20)) eligible.add(key)
        let tf = 0
        for (const field of fields) {
          const frequency = frequencies[field]
          if (!frequency) continue
          const avg = this.#lengths[field] / this.#populated[field]
          const length = this.#docs.get(key)!.terms[field].length
          tf += weights[field] * frequency / (1 - B + B * length / avg)
        }
        // A tiny profile can consist entirely of points on one subject (IDF near zero).
        const minimum = frequencies.title && this.#docs.get(key)!.terms.title.length === 1 ? floor : 0
        scores.set(key, (scores.get(key) ?? 0) + Math.max(minimum, rarity * (K1 + 1) * tf / (K1 + tf)))
      }
    }
    const phrases = [...clipped.matchAll(/["“]([^"”\n]+)["”]/gu)].slice(0, 8).map(m => tokenize(m[1]!)).filter(p => p.length > 1)
    for (const [key, score] of scores) {
      if (!phrases.length) break
      const doc = this.#docs.get(key)!
      for (const phrase of phrases) {
        const field = fields.find(f => doc.terms[f].some((word, i) => word === phrase[0] && phrase.every((p, j) => doc.terms[f][i + j] === p)))
        if (field) { scores.set(key, score + weights[field] * 0.5); break }
      }
    }
    // A single rare concept may be the whole question; a frequent body word is not enough.
    return [...scores].filter(([key, score]) => eligible.has(key) && score >= floor).sort(([, a], [, b]) => b - a)
      .slice(0, limit).map(([key]) => this.#docs.get(key)!.value)
  }
}
