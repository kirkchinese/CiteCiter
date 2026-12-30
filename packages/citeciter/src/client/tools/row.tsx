/**
 * The transcript row of a Citer tool: DSH's disclosure row with a plain sentence, a link to the place and, when
 * expanded, the raw input and output that DSH's generic row shows. Data the model cannot read falls back to the
 * generic look.
 */
import { useMemo, useRef, type ComponentProps } from 'react'
import {
  DisclosureRow, IconBrowseOutlineRegular, IconCodeOutlineRegular, IconEditOutlineRegular, IconFilesDiffOutlineRegular,
  IconFlatListOutlineRegular, IconFolderOpenOutlineRegular, IconInspectOutlineRegular, IconQuoteOutlineRegular,
  IconScreenshotOutlineRegular, IconSearchOutlineRegular, IconSparkleRegular, IconUserOutlineRegular, InspectButton, TextShimmer,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SourceLinks } from '../entry/source-links.ts'
import type { ReaderEntry } from '../reader/index.tsx'
import { pageList, rowModel, type CallFacts, type Place, type RowIcon, type RowModel, type RowState, type RowText } from './model.ts'
import css from './row.module.css'
import { dictionaries } from './locale.ts'

/** The open verbs the row is bound to. */
interface ToolRowInjected {
  readonly reader: Pick<ReaderEntry, 'openDocument' | 'openBeside'>
  readonly links: Pick<SourceLinks, 'jump'>
}

/** Props the slot gives the row. */
export type ToolRowViewProps = ToolCallViewProps & PropsLocale<'conversation'>
type ToolRowProps = ToolRowViewProps & ToolRowInjected & { tr: TranslateNS<'citeciterTools'> }
/** DSH's primitives carry their own React node type. */
type Node = ComponentProps<typeof DisclosureRow>['icon']

const ICONS: Record<RowIcon, Node> = {
  read: <IconBrowseOutlineRegular size={14} />, search: <IconSearchOutlineRegular size={14} />, outline: <IconFlatListOutlineRegular size={14} />,
  image: <IconScreenshotOutlineRegular size={14} />, mark: <IconEditOutlineRegular size={14} />, code: <IconCodeOutlineRegular size={14} />,
  source: <IconQuoteOutlineRegular size={14} />, profile: <IconUserOutlineRegular size={14} />, board: <IconInspectOutlineRegular size={14} />,
  changes: <IconFilesDiffOutlineRegular size={14} />, open: <IconFolderOpenOutlineRegular size={14} />,
}
const GENERIC_ICON: Node = <IconSparkleRegular size={14} />

type Block = { readonly type: string; readonly text?: string; readonly attachment?: unknown }

/** The call as the model reads it, from the stage the transcript has. */
function factsOf(props: ToolCallViewProps): CallFacts {
  if (props.phase === 'preparing') return { name: props.toolName, phase: 'preparing' }
  if (props.phase === 'start') return { name: props.toolName, phase: 'start', argsRaw: props.block.argsRaw }
  const { block } = props
  const content = block.content as readonly Block[]
  const text = content.flatMap(part => part.type === 'text' && typeof part.text === 'string' ? [part.text] : []).join('\n')
  return {
    name: props.toolName, phase: 'result', text, images: content.filter(part => part.type === 'image').length,
    isError: block.isError, meta: block.meta,
    ...(block.call && { argsRaw: block.call.argsRaw }), ...(block.error && { errorCode: block.error.code }),
  }
}

/** Result text as DSH's generic row flattens it: text verbatim, an image as its name and size. */
function outputOf(props: ToolCallViewProps, t: ToolRowProps['t']): string | null {
  if (props.phase !== 'result') return null
  const parts = (props.block.content as readonly Block[]).map((part) => {
    if (part.type === 'text') return part.text ?? ''
    const image = part.attachment as { name?: unknown; attachmentId?: unknown; width?: unknown; height?: unknown; bytes?: unknown } | undefined
    if (part.type === 'image' && image && typeof image.width === 'number' && typeof image.height === 'number' && typeof image.bytes === 'number')
      return `${String(image.name ?? image.attachmentId)} (${t('row.imageSize', { width: image.width, height: image.height, bytes: image.bytes })})`
    return JSON.stringify(part, null, 2)
  })
  if (parts.length === 0 && props.block.error) parts.push(`${props.block.error.name}: ${props.block.error.code}`)
  return parts.join('\n') || null
}

function inputOf(props: ToolCallViewProps): string | null {
  const raw = props.phase === 'start' ? props.block.argsRaw : props.phase === 'result' ? props.block.call?.argsRaw : undefined
  if (!raw) return null
  try { return JSON.stringify(JSON.parse(raw), null, 2) } catch (_partialArguments) { return raw }
}

function statusOf(state: RowState, t: ToolRowProps['t']): string | null {
  switch (state) {
    case 'preparing': return t('row.preparing')
    case 'running': return t('row.running')
    case 'error': return t('row.failed')
    case 'stopped': return t('row.stopped')
    default: return null
  }
}

/**
 * One Citer tool call.
 * @param props - keyed toolview props, DSH's conversation words, Citer's row words and the open verbs.
 * @returns the row.
 */
export default function CiterToolRow(props: ToolRowProps) {
  const { t, tr, toolName, useDisclosure, inspect, sessionId, reader, links } = props
  const { expanded, toggle } = useDisclosure()
  // A Topic's documents and messages open beside its source conversation.
  const source = props.useSessions(state => state.byId[sessionId]?.parentId ?? undefined)
  const root = useRef<HTMLDivElement>(null)
  /** Where the Topic shows (Citer's own Topic root, else the row), so a document too narrow to read beside it can float. */
  const box = (): { left: number; width: number } | undefined => {
    const rect = (root.current?.closest('[data-citeciter-topic]') ?? root.current)?.getBoundingClientRect()
    return rect && { left: rect.left, width: rect.width }
  }
  const facts = factsOf(props)
  let model: RowModel | undefined
  try {
    model = rowModel(facts)
  } catch (_unexpectedData: unknown) {
    model = undefined
  }
  const state: RowState = model?.state ?? (facts.phase === 'preparing' ? 'preparing' : facts.phase === 'start' ? 'running'
    : facts.errorCode === 'interrupted' ? 'stopped' : facts.isError ? 'error' : 'ok')
  const say = (text: RowText): string => {
    const params: Record<string, string | number> = {}
    for (const [name, value] of Object.entries(text.params ?? {})) {
      params[name] = typeof value === 'object' ? tr(value.pages.length > 1 ? 'pages' : 'page', { pages: pageList(value.pages, tr('pageJoin')) }) : value
    }
    return tr(text.key, params)
  }
  const go = (place: Place): (() => void) | undefined => {
    if (place.kind === 'source') return source === undefined ? undefined : () => { void links.jump(source as SessionId, { seq: place.seq }) }
    if (place.kind === 'open') return source === undefined ? undefined : () => { reader.openBeside(source, sessionId, place.meta, box(), true) }
    // The reader links back to this Topic; pairs open in the comparison view.
    return () => { reader.openDocument(source ?? sessionId, place.documentId, place.revision, place.anchor, place.title,
      { ...(source !== undefined && { topicId: sessionId }), ...(place.code && { code: true }), ...(place.page !== undefined && { page: place.page }) }) }
  }
  const open = model?.state === 'ok' && model.place ? go(model.place) : undefined
  const title = model ? say(model.title) : t('tool.title.generic')
  const input = inputOf(props)
  const output = outputOf(props, t)
  const running = state === 'running' || state === 'preparing'
  const expandable = !running && (input !== null || output !== null)
  const shown = expanded && expandable

  const content: Node = model === undefined
    ? <><span className={css.sep} data-shimmer-decoration aria-hidden /><span className={css.summary}><TextShimmer>{toolName}</TextShimmer></span></>
    : state === 'error' || state === 'stopped'
      ? <><span className={css.sep} data-shimmer-decoration aria-hidden />
        <span className={`${css.summary} ${state === 'error' ? css.error : css.stopped}`}>{model.failure ? say(model.failure) : tr(state === 'error' ? 'failed' : 'stopped')}</span></>
      : null
  // The link is its own control beside the disclosure target, so it is never a button inside the row's button.
  const accessory: Node = open && model?.action
    ? <span className={css.accessory}><span className={css.sep} aria-hidden />
      <button type="button" className={css.link} onClick={open}>{tr(model.action)}</button></span>
    : undefined
  const body = useMemo((): Node => shown ? (
    <div className={css.body}>
      <div className={css.io}>
        {input !== null && <div className={css.section}><span className={css.label}>{t('row.input')}</span><span className={css.text}>{input}</span></div>}
        {input !== null && output !== null && <span className={css.divider} aria-hidden />}
        {output !== null && <div className={css.section}><span className={css.label}>{t('row.output')}</span>
          <span className={css.text} data-error={state === 'error' || undefined}>{output}</span></div>}
      </div>
      {inspect !== undefined && <InspectButton label={t('row.inspect')} onClick={inspect} />}
    </div>
  ) : undefined, [shown, input, output, state, inspect, t])
  const status = statusOf(state, t)
  return (
    <div ref={root} className={css.root} data-inspect-scope data-tool={toolName} data-state={state} data-citer-tool={model ? model.icon : 'generic'}>
      {status !== null && <span className={css.hidden}>{status}</span>}
      <DisclosureRow leadingClassName={css.leading} titleClassName={css.title} icon={model ? ICONS[model.icon] : GENERIC_ICON} title={title}
        running={running} open={shown} expandable={expandable} expandOnRowClick keepContentWhenOpen onToggle={toggle} collapsedContent={content}
        headerAccessory={accessory}>
        {body}
      </DisclosureRow>
    </div>
  )
}

/**
 * The row component once its chunk has arrived: its words are registered and the open verbs bound.
 * @param words - registers the dictionaries on the plugin's lifetime and returns the translator.
 * @param reader - opens a document at a place.
 * @param links - jumps to a message of the source conversation.
 * @returns the module shape `React.lazy` expects.
 */
export function load(words: (value: typeof dictionaries) => TranslateNS<'citeciterTools'>, reader: ToolRowInjected['reader'], links: ToolRowInjected['links']) {
  const tr = words(dictionaries)
  return { default: (props: ToolRowViewProps) => <CiterToolRow {...props} reader={reader} links={links} tr={tr} /> }
}
