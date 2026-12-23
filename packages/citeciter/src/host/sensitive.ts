/** Shared credential checks for stored files, teaching material and model-visible excerpts. */
const codeFile = /\.(?:[cm]?[jt]sx?|py|rs|go|java|kt|swift|cpp|c|h|cs|rb|php|scala)$/iu

// Match names at the end of an assignment key, including compound snake, kebab and camel names.
const qualifier = /(?:secret|access|signing|encryption|decryption|private|master|auth|service|account|session|client|webhook|api|hmac|consumer|shared|jwt|symmetric)/iu
const key = new RegExp(`${qualifier.source}[_ -]?key$`, 'iu')
const name = new RegExp(`(?:password|passwd|pwd|passphrase|secret|token|connection[_ -]?string|credentials?|密码|口令|密钥|令牌|凭据|连接字符串|${qualifier.source}[\\w-]{0,48}[_ -]?key)`, 'iu')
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

/** Reject credential-shaped data on either side of a patch. A nonliteral code reference is not a credential. */
export function sensitive(text: string, path = ''): boolean {
  if (credentials.some(pattern => pattern.test(text)) || element.test(text)) return true
  for (const match of text.matchAll(assignment)) {
    const start = match.index + match[0].length
    const value = text.slice(start, start + 256)
    if (!value || /^[,;)}\]]/u.test(value)) continue
    const prefix = text.slice(Math.max(0, match.index - 48), match.index)
    const code = codeFile.test(path) || /(?:const|let|var|readonly|private|public)\s+[\w$]*$/u.test(prefix)
    if (/\btype\s+[\w$]*$/u.test(prefix) && /^(?:\{|keyof\b|typeof\b)/u.test(value)) continue
    // Compound UI/storage slot identifiers (e.g. sessionOrderKey) are not themselves session keys.
    if (code && /key$/iu.test(match[1]!) && !key.test(match[1]!) &&
      /^(?:0\b|`\$\{|["'](?:__[\w.-]+__|[a-z]+(?:[A-Z][a-z]+)+|[a-z]+(?:[.-][a-z]+)+\.v\d+)["'])/u.test(value)) continue
    if (code && /^\$?\{\s*[\w$]/u.test(value)) continue
    if (/^["'`\d]|^\[\s*["'`]|^\{\s*["'`]/u.test(value)) return true
    if (/^(?:string|str|boolean|number|object|any|unknown|undefined|null|void|never|Token|[A-Z][\w]*Token)[ \t]*(?:[|;,)}=\[\]\r\n]|\\n|$)/u.test(value)) continue
    if (/^(?:await\s+)?[a-z_$][\w$]*(?:(?:\?\.|\.)[\w$]+)*\s*\(|^process\.env(?:\.|\[)/iu.test(value)) continue
    if (code && /^[a-z_$][\w$]*(?:\.|\?\.|<[^;\n]+>\s*\(|\s*[,;)}]|\s*$)/iu.test(value)) continue
    return true
  }
  return false
}
