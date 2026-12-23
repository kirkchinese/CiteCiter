/** Contents list with one dot per mark in the color of its kind, so the reader sees where the marks are. */
import type { Tone, Row } from './layout.ts'
import css from './paper.module.css'

const SHOWN_DOTS = 5

export function Contents({ rows, dots, current, go, label }: {
  rows: readonly Row[]; dots: ReadonlyMap<string, Tone[]>; current: number; go(row: Row): void; label: string
}) {
  return <nav className={css.contents} aria-label={label}>
    {rows.map((row, i) => row.depth > 2 ? null : <button type="button" key={row.id} className={css.row} data-depth={row.depth}
      aria-current={i === current} onClick={() => go(row)}>
      <span>{row.title}</span>
      {dots.has(row.id) && <span className={css.dots} aria-hidden="true">
        {dots.get(row.id)!.slice(0, SHOWN_DOTS).map((tone, n) => <i key={n} className={css.dot} data-tone={tone} />)}
        {dots.get(row.id)!.length > SHOWN_DOTS && <span>+{dots.get(row.id)!.length - SHOWN_DOTS}</span>}
      </span>}
    </button>)}
  </nav>
}
