import type { CodeSurfaceProps } from './contract.ts'

/** A display label only; the lecture protocol still uses old8 to identify the original line. */
export function lineLabel(t: CodeSurfaceProps['t'] | undefined, old: boolean, from: number, to = from) {
  const lines = to > from ? `${from}–${to}` : String(from)
  return old && t ? t('beforeLines', { lines }) : lines
}
