/** Fenwick prefix sums: heights update and deep jumps cost O(log n), including measured flow rows. */
export class Heights {
  readonly length: number
  #tree: Float64Array
  #values: Float64Array

  constructor(count: number, estimate: number) {
    if (!Number.isInteger(count) || count < 1 || count > 250_000 || !Number.isFinite(estimate) || estimate <= 0)
      throw new RangeError('Invalid layout')
    this.length = count
    this.#values = new Float64Array(count).fill(estimate)
    this.#tree = new Float64Array(count + 1)
    for (let i = 1; i <= count; i++) this.#tree[i] = (i & -i) * estimate
  }
  set(index: number, height: number): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.length || !Number.isFinite(height) || height <= 0)
      throw new RangeError('Invalid row')
    const delta = height - this.#values[index]!
    if (Math.abs(delta) < 0.1) return false
    this.#values[index] = height
    for (let i = index + 1; i <= this.length; i += i & -i) this.#tree[i] = this.#tree[i]! + delta
    return true
  }
  height(index: number): number { return this.#values[index]! }
  top(index: number): number {
    let y = 0
    for (let i = index; i > 0; i -= i & -i) y += this.#tree[i]!
    return y
  }
  at(y: number): number {
    let index = 0
    for (let bit = 1 << Math.floor(Math.log2(this.length)); bit; bit >>= 1) {
      const next = index + bit
      if (next <= this.length && this.#tree[next]! <= y) { y -= this.#tree[next]!; index = next }
    }
    return Math.min(index, this.length - 1)
  }
}

/** Physical numbers take precedence; an explicit label lookup must resolve uniquely. */
export function resolvePage(input: string, count: number, labels?: readonly string[] | null, asLabel = false): number | undefined {
  const s = input.trim()
  if (!asLabel && /^[1-9]\d*$/u.test(s)) return Number(s) <= count ? Number(s) : undefined
  const at = labels?.indexOf(s) ?? -1
  return s && at >= 0 && at < count && labels?.lastIndexOf(s) === at ? at + 1 : undefined
}
