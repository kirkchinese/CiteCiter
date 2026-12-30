/**
 * 对照代码: a passage of the paper next to the real lines that implement it. Rows come from the Host as read from the
 * workspace; they are drawn with the code editor's own row styles and palette, so code looks the same everywhere.
 */
import { memo, useMemo, type ReactNode } from 'react'
import type { Box } from '@citeciter/reader'
import { Button } from '../../ui/buttons.tsx'
import { classes } from '../../ui/buttons.tsx'
import { lineSpans } from '../../code/diff.ts'
import editor from '../../code/editor.module.css'
import type { PaperPair } from '../../../shared/paper.ts'
import type { ReaderT } from '../locale.ts'
import { displayBoxes, lineSpan, markPort, pairMarks, partTone } from './layout.ts'
import { Card, Margin, type MarginItem } from './view.tsx'
import css from './paper.module.css'

export interface CodeContext {
  t: ReaderT
  render(text: string): ReactNode
  activate(id: string | undefined): void
  /** Open a workspace file at a line in DSH's editor. */
  open(path: string, line: number): void
  ask(pair: PaperPair): void
  busy: boolean
}

/** The verdict is a word, never a color alone. */
const VERDICT_TONES: Record<PaperPair['verdict'], string> = { same: 'green', variant: 'orange', differs: 'magenta', missing: 'grey', extra: 'grey' }

function basename(path: string) { return path.split(/[\\/]/u).at(-1) || path }

function CodeBlock({ block, t }: { block: PaperPair['code'][number]; t: ReaderT }) {
  const marks = new Map(block.marks.map(mark => [mark.line, mark]))
  return <div className={classes(editor.editor, css.code)} role="group" aria-label={block.path}>
    <div className={classes(editor.scroll, css.codeScroll)}>
      <div className={css.codeLines}>{block.rows.map((row, i) => {
        const line = row.new ?? row.old
        const mark = line === undefined ? undefined : marks.get(line)
        // A marked row takes focus, so keyboard readers can move its label aside like the pointer does.
        return <div key={i} className={classes(editor.row, css.codeRow)} data-line={line} data-kind={row.kind} tabIndex={mark ? 0 : undefined}
          data-tone={mark ? partTone(mark.part) : undefined}>
          <div className={editor.source}>
            {lineSpans(row).map((span, n) => <span key={n} data-token={span.token} data-changed={span.changed || undefined}>{span.text}</span>)}
          </div>
          {mark && <span className={css.chip}>{mark.label || (mark.part === undefined ? t('notInPaper') : '')}</span>}
        </div>
      })}</div>
    </div>
  </div>
}

export function PairBody({ pair, context }: { pair: PaperPair; context: CodeContext }) {
  const { t } = context
  return <div className={css.pairBody}>
    {pair.code.map(block => <CodeBlock key={block.path} block={block} t={t} />)}
    <div className={css.body}>
      <div className={css.text}>{context.render(pair.text)}</div>
      {pair.verdict === 'missing' && pair.searched?.length ? <details className={css.searched}>
        <summary>{t('searched', { n: pair.searched.length })}</summary>
        <ul>{pair.searched.map(path => <li key={path} title={path}>{path}</li>)}</ul>
      </details> : null}
      <p className={css.note}>{t('pairChecked')}</p>
      <div className={css.actions}>
        <Button size="sm" disabled={context.busy} onClick={() => context.ask(pair)}>{t('askThis')}</Button>
      </div>
    </div>
  </div>
}

export function FileChip({ pair }: { pair: PaperPair }) {
  const block = pair.code[0]
  if (!block) return null
  const span = lineSpan(block.rows)
  return <span className={css.file} title={block.path}>{basename(block.path)}{span && `:${span}`}{pair.code.length > 1 && ` +${pair.code.length - 1}`}</span>
}

interface CodePageProps {
  number: number
  angle: number
  width: number
  height: number
  text?: Box | undefined
  columns?: readonly Box[] | undefined
  origin?: [number, number] | undefined
  visible?: number | undefined
  visibleHeight?: number | undefined
  onText?: ((text: Box, width: number) => void) | undefined
  pairs: readonly PaperPair[] | undefined
  numbers: ReadonlyMap<string, number>
  active: string | undefined
  hovered: string | undefined
  gutter: number
  context: CodeContext
  more(ids: string[]): void
}

/** Pairs of one page: the parts of a formula in their colors on the page and in the code. */
export const CodePage = memo(function CodePage({ pairs, numbers, context, number: _page, visibleHeight: _shown, ...rest }: CodePageProps) {
  const { angle, width, height } = rest
  const items = useMemo<MarginItem[]>(() => (pairs ?? []).flatMap(pair => {
    const marks = pairMarks(pair).map(mark => ({ tone: mark.tone, boxes: displayBoxes(mark.boxes, angle, width, height) }))
    const place = pair.place?.anchor.parts.flatMap(part => part.kind === 'page' && part.page === pair.page ? part.boxes : [])
    const anchor = place?.length ? displayBoxes(place, angle, width, height) : marks.flatMap(mark => mark.boxes)
    if (!anchor.length) return []
    return [{ id: pair.id, number: numbers.get(pair.id) ?? 0, weight: pair.verdict === 'same' ? 2 : 1, tone: VERDICT_TONES[pair.verdict],
      marks, port: markPort(anchor), owned: true }]
  }), [pairs, numbers, angle, width, height])
  const byId = useMemo(() => new Map(pairs?.map(pair => [pair.id, pair])), [pairs])
  const { t } = context
  return <Margin {...rest} items={items} t={t} card={(item, place) => {
    const pair = byId.get(item.id)!
    const block = pair.code[0], first = block?.marks[0]?.line ?? block?.rows[0]?.new ?? 1
    return <Card id={pair.id} number={item.number} tone={item.tone} title={pair.title} {...place} activate={context.activate}
      aria={t('markLabel', { n: item.number, title: pair.title })}
      label={<><span className={css.verdict} data-tone={VERDICT_TONES[pair.verdict]}>{t(`verdict_${pair.verdict}`)}</span><FileChip pair={pair} /></>}
      extra={place.open && block ? <Button size="sm" onClick={() => context.open(block.path, first)}>{t('openFile')}</Button> : undefined}>
      <PairBody pair={pair} context={context} />
    </Card>
  }} />
})
export const verdictTone = (pair: PaperPair) => VERDICT_TONES[pair.verdict]

/** Before any comparison: what it does, and the one button that opens the start panel. */
export function CodeEmpty({ t, panel, width, start }: { t: ReaderT; panel: string; width?: number | undefined
  /** Opens the start panel beside the page instead of the popover. */
  start?: (() => void) | undefined }) {
  return <div className={css.empty} data-compact={width === undefined} style={width === undefined ? undefined : { width }}>
    <strong>{t('modeCode')}</strong>
    <p>{t('codeEmpty')}</p>
    <Button size="sm" variant="primary" {...start ? { onClick: start } : { popoverTarget: panel }} data-code-start="">{t('codeStart')}</Button>
  </div>
}
