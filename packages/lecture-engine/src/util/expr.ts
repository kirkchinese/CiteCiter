/**
 * Restricted arithmetic expressions: numbers, `+ - * / ^`, parentheses, implicit multiplication after a number or a
 * closing parenthesis (`2x`, `3(x+1)`, `(x+1)(x-1)`), the constants pi, e, tau, a fixed set of Math functions and the
 * variables a caller allows (x, t, scene parameters). Nothing else is accepted.
 */

/** A compiled expression with the variable names it reads. */
export interface Expression {
  readonly source: string
  readonly vars: readonly string[]
  evaluate(env: Readonly<Record<string, number>>): number
}

type Node = (env: Readonly<Record<string, number>>) => number

const FUNCTIONS: Readonly<Record<string, (...args: number[]) => number>> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
  sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, log: Math.log, ln: Math.log, log10: Math.log10, log2: Math.log2,
  min: Math.min, max: Math.max, pow: Math.pow, floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
}
const CONSTANTS: Readonly<Record<string, number>> = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 }

/**
 * Compile an expression.
 * @param source - expression text.
 * @param variables - names the expression may read.
 * @throws an Error naming the first unexpected token.
 */
export function compileExpression(source: string, variables: Iterable<string>): Expression {
  const allowed = new Set(variables)
  const tokens = source.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+|[A-Za-z_][A-Za-z0-9_]*|\*\*|[-+*/^(),·×÷]|\S/gu) ?? []
  const used = new Set<string>()
  let index = 0
  const peek = (): string | undefined => tokens[index]
  const fail = (message: string): never => { throw new Error(`expression "${source}": ${message}`) }
  const take = (expected?: string): string => {
    const token = tokens[index]
    if (token === undefined || (expected !== undefined && token !== expected)) fail(`expected ${expected ?? 'a value'} at ${token ?? 'end'}`)
    index += 1
    return token!
  }
  const startsPrimary = (token: string | undefined): boolean => token !== undefined && (/^(?:\d|\.\d)/u.test(token) || /^[A-Za-z_]/u.test(token) || token === '(')
  const primary = (): Node => {
    const token = take()
    if (/^(?:\d|\.\d)/u.test(token)) { const value = Number(token); return () => value }
    if (token === '(') { const inner = sum(); take(')'); return inner }
    if (token === '-') { const inner = power(); return env => -inner(env) }
    if (token === '+') return power()
    const name = token
    const lower = name.toLowerCase()
    if (allowed.has(name)) { used.add(name); return env => env[name] ?? Number.NaN }
    if (Object.hasOwn(CONSTANTS, lower)) { const value = CONSTANTS[lower]!; return () => value }
    if (Object.hasOwn(FUNCTIONS, lower)) {
      const fn = FUNCTIONS[lower]!
      take('(')
      const args: Node[] = [sum()]
      while (peek() === ',') { take(','); args.push(sum()) }
      take(')')
      return env => fn(...args.map(arg => arg(env)))
    }
    return fail(`unknown name or symbol "${token}"${allowed.size > 0 ? ` (allowed: ${[...allowed].join(', ')})` : ''}`)
  }
  const power = (): Node => {
    const base = primary()
    if (peek() === '^' || peek() === '**') { take(); const exponent = unary(); return env => base(env) ** exponent(env) }
    return base
  }
  const unary = (): Node => {
    if (peek() === '-') { take(); const inner = unary(); return env => -inner(env) }
    if (peek() === '+') { take(); return unary() }
    return power()
  }
  const product = (): Node => {
    let left = power()
    for (;;) {
      const next = peek()
      if (next === '*' || next === '/' || next === '·' || next === '×' || next === '÷') {
        take()
        const right = power()
        const previous = left
        left = next === '/' || next === '÷' ? env => previous(env) / right(env) : env => previous(env) * right(env)
      } else if (startsPrimary(next) && index > 0 && /^(?:\d|\.\d|\))/u.test(tokens[index - 1]!)) {
        const right = power()
        const previous = left
        left = env => previous(env) * right(env)
      } else return left
    }
  }
  const sum = (): Node => {
    let left = product()
    while (peek() === '+' || peek() === '-') {
      const op = take()
      const right = product()
      const previous = left
      left = op === '+' ? env => previous(env) + right(env) : env => previous(env) - right(env)
    }
    return left
  }
  if (tokens.length === 0) fail('empty')
  const root = sum()
  if (index !== tokens.length) fail(`unexpected "${tokens[index]}"`)
  return { source, vars: [...used], evaluate: root }
}

/** Evaluate a coordinate that is a number or an expression of parameters. */
export function evaluateCoord(value: number | string, params: Readonly<Record<string, number>>): number {
  if (typeof value === 'number') return value
  return compileExpression(value, Object.keys(params)).evaluate(params)
}
