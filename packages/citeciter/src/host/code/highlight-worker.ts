/** Shiki colors encode palette indexes, not CSS. Only a lecture that needs a grammar loads it. */
import { setImmediate } from 'node:timers/promises'
import { parentPort } from 'node:worker_threads'
import { TOKEN_CLASSES, type TokenClass } from '@citeciter/lecture-engine'
import type { GrammarState, HighlighterCore, LanguageInput, ThemedToken } from '@shikijs/core'
import type { Row } from './material.ts'

const grammars: Record<string, () => LanguageInput> = {
  typescript: () => import('@shikijs/langs/typescript'),
  tsx: () => import('@shikijs/langs/tsx'),
  javascript: () => import('@shikijs/langs/javascript'),
  jsx: () => import('@shikijs/langs/jsx'),
  json: () => import('@shikijs/langs/json'),
  python: () => import('@shikijs/langs/python'),
  java: () => import('@shikijs/langs/java'),
  c: () => import('@shikijs/langs/c'),
  cpp: () => import('@shikijs/langs/cpp'),
  csharp: () => import('@shikijs/langs/csharp'),
  go: () => import('@shikijs/langs/go'),
  rust: () => import('@shikijs/langs/rust'),
  kotlin: () => import('@shikijs/langs/kotlin'),
  swift: () => import('@shikijs/langs/swift'),
  php: () => import('@shikijs/langs/php'),
  ruby: () => import('@shikijs/langs/ruby'),
  shellscript: () => import('@shikijs/langs/shellscript'),
  powershell: () => import('@shikijs/langs/powershell'),
  sql: () => import('@shikijs/langs/sql'),
  html: () => import('@shikijs/langs/html'),
  css: () => import('@shikijs/langs/css'),
  scss: () => import('@shikijs/langs/scss'),
  vue: () => import('@shikijs/langs/vue'),
  svelte: () => import('@shikijs/langs/svelte'),
  yaml: () => import('@shikijs/langs/yaml'),
  toml: () => import('@shikijs/langs/toml'),
  xml: () => import('@shikijs/langs/xml'),
  markdown: () => import('@shikijs/langs/markdown'),
  lua: () => import('@shikijs/langs/lua'),
  dart: () => import('@shikijs/langs/dart'),
  r: () => import('@shikijs/langs/r'),
  matlab: () => import('@shikijs/langs/matlab'),
  latex: () => import('@shikijs/langs/latex'),
  dockerfile: () => import('@shikijs/langs/dockerfile'),
}

const scopes: Record<TokenClass, string[]> = {
  plain: [],
  keyword: ['keyword', 'storage', 'constant.language', 'variable.language', 'support.type.primitive'],
  control: ['keyword.control', 'keyword.operator.new', 'keyword.operator.expression', 'storage.modifier.import'],
  string: ['string', 'markup.inline.raw'],
  number: ['constant.numeric', 'constant.other.color'],
  comment: ['comment', 'punctuation.definition.comment'],
  function: ['entity.name.function', 'support.function', 'variable.function'],
  type: ['entity.name.type', 'entity.name.class', 'entity.other.inherited-class', 'support.class', 'support.type'],
  variable: ['variable', 'meta.definition.variable'],
  property: ['variable.other.property', 'meta.object-literal.key', 'support.type.property-name', 'entity.name.tag.yaml'],
  constant: ['variable.other.constant', 'constant.other', 'support.constant'],
  operator: ['keyword.operator'],
  tag: ['entity.name.tag', 'punctuation.definition.tag'],
  attribute: ['entity.other.attribute-name'],
  regexp: ['string.regexp'],
  escape: ['constant.character.escape', 'constant.other.character-class.regexp'],
}
const theme = 'citer'
let core: Promise<HighlighterCore> | undefined
async function createCore(): Promise<HighlighterCore> {
  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([import('@shikijs/core'), import('@shikijs/engine-javascript')])
  return createHighlighterCore({
    engine: createJavaScriptRegexEngine({ forgiving: true }),
    themes: [{ name: theme, type: 'dark', fg: '#000000', bg: '#ffffff',
      settings: TOKEN_CLASSES.map((name, index) => ({ scope: scopes[name], settings: { foreground: `#${index.toString(16).padStart(6, '0')}` } })),
    }],
  })
}

function runs(tokens: ThemedToken[], text: string): number[] | undefined {
  if (tokens.map(token => token.content).join('') !== text) return
  const result: number[] = []
  for (const token of tokens) {
    const type = Number.parseInt(token.color?.slice(1) ?? '0', 16)
    if (!Number.isInteger(type) || type < 0 || type >= TOKEN_CLASSES.length) return
    if (result.at(-1) === type) result[result.length - 2]! += token.content.length
    else if (token.content) result.push(token.content.length, type)
  }
  return result.length ? result : undefined
}

/** Never carry a removed line's grammar state into the new file, or guess across missing hunks. */
async function tokenize(highlighter: HighlighterCore, lang: string, rows: Row[], side: 'old' | 'new'): Promise<void> {
  let grammarState: GrammarState | undefined
  for (let start = 0; start < rows.length;) {
    let end = start
    while (end < rows.length && end - start < 200 && rows[end]!.text.length <= 2000 &&
      (end === start || rows[end]![side] === rows[end - 1]![side]! + 1)) end++
    if (start === end) { grammarState = undefined; start++; continue }
    if (start && rows[start]![side] !== rows[start - 1]![side]! + 1) grammarState = undefined
    const source = rows.slice(start, end).map(row => row.text).join('\n')
    const tokens = highlighter.codeToTokensBase(source, { lang, theme, grammarState })
    grammarState = highlighter.getLastGrammarState(tokens)
    for (let i = start; i < end; i++) {
      const row = rows[i]!
      if (side === 'new' || row.kind === 'remove') row.tokens = runs(tokens[i - start] ?? [], row.text)
    }
    start = end
    await setImmediate()
  }
}

parentPort?.on('message', async ({ lang, rows }: { lang: string; rows: Row[] }) => {
  if (!Object.hasOwn(grammars, lang)) return parentPort?.postMessage('unsupported language')
  try {
    const highlighter = await (core ??= createCore())
    if (!highlighter.getLoadedLanguages().includes(lang)) await highlighter.loadLanguage(grammars[lang]!())
    await tokenize(highlighter, lang, rows.filter(row => row.kind !== 'remove'), 'new')
    const last = rows.findLastIndex(row => row.kind === 'remove')
    if (last >= 0) await tokenize(highlighter, lang, rows.slice(0, last + 1).filter(row => row.kind !== 'add'), 'old')
    parentPort?.postMessage(rows.map(row => row.tokens))
  } catch (_tokenizerUnavailable) {
    parentPort?.postMessage('tokenizer unavailable')
  }
})
