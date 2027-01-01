/** Shared credential checks for stored files, teaching material and model-visible excerpts. */
const codeFile = /\.(?:[cm]?[jt]sx?|py|rs|go|java|kt|swift|cpp|c|h|cs|rb|php|scala)$/iu

// Match names at the end of an assignment key, including compound snake, kebab and camel names.
const qualifier = /(?:secret|access|signing|encryption|decryption|private|master|auth|service|account|session|client|webhook|api|hmac|consumer|shared|jwt|symmetric)/iu
const key = new RegExp(`${qualifier.source}[_ -]?key$`, 'iu')
const name = new RegExp(`(?:password|passwd|pwd|passphrase|secret|token|connection[_ -]?string|credentials?|密码|口令|助记词|密钥|令牌|凭据|连接字符串|${qualifier.source}[\\w-]{0,48}[_ -]?key)`, 'iu')
const assignment = new RegExp(`(${name.source})` + /["'`]?\s*(?:\??:\s*(?:string|str|bytes)\s*)?(?:=(?!=|>)|:|：)\s*/u.source, 'giu')
const element = new RegExp(`(?<![\\w$])<[\\w.:-]{0,64}${name.source}(?:\\s+[\\w:.-]+\\s*=\\s*["'][^"'\\n]*["'])*\\s*>\\s*[^\\s<]|\\b(?:name|key)\\s*=\\s*["'][^"'\\n]*${name.source}["'][^>\\n]*\\bvalue\\s*=`, 'iu')

// A token can appear outside a key/value pair, for example inside a constructor, a URL or prose.
const credentials = [
  /-----BEGIN [^\n]*PRIVATE KEY|\b(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-|AKIA)[a-z0-9_-]{12,}|\bbearer\s+\S{8,}|:\/\/[^\s/:]+:[^\s/]+@/iu,
  /\b(?:(?:sk|rk)_(?:live|test)_[a-zA-Z0-9]{16,}|AIza[\w-]{32,}|ya29\.[\w.-]{20,}|ASIA[A-Z0-9]{16})/u,
  /\b(?:glpat-[\w-]{20,}|npm_[a-zA-Z0-9]{32,}|hf_[a-zA-Z0-9]{30,}|SG\.[\w-]{20,}\.[\w-]{32,})/u,
  /\b(?:shp(?:at|ca|pa|ss)_[a-f0-9]{32}|dop_v1_[a-f0-9]{64}|xapp-[\w-]{32,})/iu,
  /\beyJ[\w-]{7,}\.[\w-]{3,}\.[\w-]{12,}/u,
]

const prose = /\.(?:md|markdown|mdx|txt|rst|tex|adoc)$/iu
// A passphrase is made of plain words, so its value never reads as prose.
const wordSecret = /passphrase|口令|助记词/iu
const cjk = /[\u3400-\u9fff\uf900-\ufaff]/u
// A person types these secrets, so plain words can be the real value; machine secrets (tokens, keys) never are.
const typed = /^(?:password|passwd|pwd|密码|secret|credentials?|凭据|connection[_ -]?string|连接字符串)$/iu
const functionWord = /(?<![\p{L}\p{N}])(?:the|a|an|is|are|was|see|use|in|on|at|of|for|to|from|by|with|not|no|none|must|should|your|our|their|same|as|or|and|if|when|required|optional)(?![\p{L}\p{N}])/iu
const sentencePunctuation = /[,()?，（）？]|\.\s/u

/** Front matter and fenced code inside a prose file keep the strict rule. */
function strictZones(text: string): [number, number][] {
  const zones: [number, number][] = []
  const front = /^(---|\+\+\+)\r?\n[\s\S]*?\n\1[ \t]*(?:\r?\n|$)/u.exec(text)
  if (front) zones.push([0, front[0].length])
  let open: { start: number; fence: string } | undefined
  for (const line of text.matchAll(/^ {0,3}(`{3,}|~{3,}).*$/gmu)) {
    const fence = line[1]!
    if (!open) open = { start: line.index, fence }
    else if (fence[0] === open.fence[0] && fence.length >= open.fence.length && line[0].trim() === fence) {
      zones.push([open.start, line.index + line[0].length])
      open = undefined
    }
  }
  if (open) zones.push([open.start, text.length])
  return zones
}

/** A value that reads as a sentence: two words or any CJK, unquoted, and no run that looks generated or typed as a password. */
function natural(value: string): boolean {
  const line = value.trim()
  if (!line || /^["'`「『]|`|"[^"]*"/u.test(line)) return false
  const runs = line.split(/[\s\u3000-\u303f\uff00-\uff0f\uff1a-\uff20\u3400-\u9fff\uf900-\ufaff]+/u)
    .map(run => run.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '')).filter(Boolean)
  if (!cjk.test(line) && runs.length < 2) return false
  return runs.every(run => !(/\p{L}/u.test(run) && /\p{N}/u.test(run)) && !/[_\-+/=@#$!]/u.test(run)
    && !(/\p{Lu}/u.test(run.slice(1)) && /\p{Ll}/u.test(run.slice(1))) && !/\d{5}/u.test(run))
}

/** A typed secret's value reads as prose only with a sign of a sentence: a function word or inner punctuation, or a CJK phrase. */
function described(value: string): boolean {
  const line = value.trim()
  if (cjk.test(line)) return /[\u3400-\u9fff\uf900-\ufaff]{4,}/u.test(line) && !/[\p{Script=Latin}\p{Nd}]{4,}/u.test(line)
  return functionWord.test(line) || sentencePunctuation.test(line)
}

/**
 * Offset of the first credential-shaped text, if any. In a prose file (by `path`) an assignment whose value is a plain
 * sentence is a description, not a credential; every other case and every call without a path stays strict.
 */
export function secretAt(text: string, path = ''): number | undefined {
  const hits = [...credentials, element].map(pattern => pattern.exec(text)?.index).filter(index => index !== undefined)
  if (hits.length) return Math.min(...hits)
  let zones: [number, number][] | undefined
  for (const match of text.matchAll(assignment)) {
    const start = match.index + match[0].length
    const value = text.slice(start, start + 256)
    if (!value || /^[,;)}\]]/u.test(value)) continue
    if (prose.test(path) && !wordSecret.test(match[1]!)) {
      zones ??= strictZones(text)
      const end = text.indexOf('\n', start)
      const line = text.slice(start, end < 0 ? text.length : end)
      if (!zones.some(([from, to]) => match.index >= from && match.index < to) && natural(line) && (!typed.test(match[1]!) || described(line))) continue
    }
    const prefix = text.slice(Math.max(0, match.index - 48), match.index)
    const code = codeFile.test(path) || /(?:const|let|var|readonly|private|public)\s+[\w$]*$/u.test(prefix)
    if (/\btype\s+[\w$]*$/u.test(prefix) && /^(?:\{|keyof\b|typeof\b)/u.test(value)) continue
    // Compound UI/storage slot identifiers (e.g. sessionOrderKey) are not themselves session keys.
    if (code && /key$/iu.test(match[1]!) && !key.test(match[1]!) &&
      /^(?:0\b|`\$\{|["'](?:__[\w.-]+__|[a-z]+(?:[A-Z][a-z]+)+|[a-z]+(?:[.-][a-z]+)+\.v\d+)["'])/u.test(value)) continue
    if (code && /^\$?\{\s*[\w$]/u.test(value)) continue
    if (/^["'`\d]|^\[\s*["'`]|^\{\s*["'`]/u.test(value)) return match.index
    if (/^(?:string|str|boolean|number|object|any|unknown|undefined|null|void|never|Token|[A-Z][\w]*Token)[ \t]*(?:[|;,)}=\[\]\r\n]|\\n|$)/u.test(value)) continue
    // In prose `hunter2 (change it later)` is a value and a remark, not a call.
    const call = prose.test(path) ? /^(?:await\s+)?[a-z_$][\w$]*(?:(?:\?\.|\.)[\w$]+)*\(|^process\.env(?:\.|\[)/iu
      : /^(?:await\s+)?[a-z_$][\w$]*(?:(?:\?\.|\.)[\w$]+)*\s*\(|^process\.env(?:\.|\[)/iu
    if (call.test(value)) continue
    if (code && /^[a-z_$][\w$]*(?:\.|\?\.|<[^;\n]+>\s*\(|\s*[,;)}]|\s*$)/iu.test(value)) continue
    return match.index
  }
  return undefined
}

/** Reject credential-shaped data on either side of a patch. A nonliteral code reference is not a credential. */
export function sensitive(text: string, path = ''): boolean {
  return secretAt(text, path) !== undefined
}
