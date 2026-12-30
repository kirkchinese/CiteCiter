import { useId, useRef, useState, type KeyboardEvent } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { CHANGES_LIMIT, pathView, preselect, type ChangedFile, type CodeChanges, type CodeChangesInput, type ExplainInput, type ExplainResult } from '../../shared/code.ts'
import type { TopicFeed } from '../topic-feed.ts'
import { modelLabel, type ModelDirectorySnapshot } from '../model.ts'
import { failureReason } from '../streams.ts'
import { Button, Tooltip } from '../ui/buttons.tsx'
import { ChevronDownIcon, CiterIcon } from '../ui/icons.tsx'
import { blockedReasons, explainOnce, initialSelection, load as weigh, needsPicker, previousLecture, recipient, selectable, selectedPaths, type ChangeSummary } from './changes.ts'
import css from './change-row.module.css'
import { dictionaries } from './locale.ts'
import { newId } from '../new-id.ts'

export interface ChangeInjected {
  hooks: { topics: TopicFeed; entries: ObservableSnapshot<unknown>; topicModel: ObservableSnapshot<unknown>; models: ObservableSnapshot<ModelDirectorySnapshot | undefined> }
  uncertain: Map<string, ExplainInput>
  summary(input: CodeChangesInput): Promise<CodeChanges>
  explain(input: ExplainInput): Promise<ExplainResult>
  open(topicId: string): void
  /** Registers this chunk's strings on first use; other keys fall back to the common dictionary. */
  locale(value: typeof dictionaries): Translate
}

export type ChangeProps = PropsRuntime<'conversation.chat.turnTail'> & PropsLocale<'citeciter'> & InjectFace<ChangeInjected>
type Translate = TranslateNS<'citeciterChanges' | 'citeciter'>

function reason(t: Translate, file: ChangedFile): string | undefined {
  if (!file.omitted) return undefined
  return file.omitted === 'secret' && file.line ? t('changes.secretLine', { line: file.line }) : t(`changes.${file.omitted}`)
}

function Picker({ summary, again, t, start, id, initial, groups, remember, escape }: {
  summary: ChangeSummary; again: boolean; t: Translate; start(files: number[]): void; id: string; initial?: number[] | undefined
  groups: ModelDirectorySnapshot['groups'] | undefined
  remember(files: number[]): void
  escape(event: KeyboardEvent<HTMLElement>): void
}) {
  const [selected, setSelected] = useState(() => new Set(initial ?? initialSelection(summary)))
  const [active, setActive] = useState(0)
  const { files, model, total } = summary
  const view = pathView(files.map(file => file.path), summary.home)
  const open = files.filter(file => file.omitted === undefined)
  const crowded = preselect(files).length < open.length
  const { lines, over } = weigh(files, selected)
  const blocked = blockedReasons(files)
  const reasons = blocked.map(([kind, count]) => t(`changes.count.${kind}`, { count })).join(t('changes.separator'))
  const number = (value: number) => value.toLocaleString()
  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const index = event.key === 'ArrowDown' ? Math.min(active + 1, files.length - 1)
      : event.key === 'ArrowUp' ? Math.max(active - 1, 0)
        : event.key === 'Home' ? 0 : event.key === 'End' ? files.length - 1 : undefined
    if (index === undefined) return
    event.preventDefault()
    event.stopPropagation()
    const row = event.currentTarget.children[index]
    if (index === active) row?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    else row?.querySelector('input')?.focus({ preventScroll: true })
  }
  return <div className={css.picker} id={id} onKeyDown={escape}>
    {view.base && <div className={css.folder} title={view.base}>{t('changes.folder', { folder: view.base })}</div>}
    <div className={css.files} role="group" aria-label={t('changes.pick')} onKeyDown={navigate}>
      {files.map((file, index) => <label key={file.index} className={css.file}>
        {/* Native disabled checkboxes cannot receive focus to announce their omission reason. */}
        <input type="checkbox" tabIndex={index === active ? 0 : -1} onFocus={event => {
          setActive(index)
          event.currentTarget.labels?.[0]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
        }}
          checked={selected.has(file.index)} aria-disabled={!selectable(file)}
          onClick={event => { if (!selectable(file)) event.preventDefault() }} onChange={event => {
            if (!selectable(file)) return
            const next = new Set(selected)
            if (event.target.checked) next.add(file.index)
            else next.delete(file.index)
            setSelected(next)
            remember([...next])
          }} />
        <span className={css.path} title={file.path}>{view.short(file.path)}</span>
        {file.omitted && <span className={css.reason}>{reason(t, file)}</span>}
        {/* A file rebuilt from the log has no counts when it is left out; +0 −0 would claim it is unchanged. */}
        {(!file.omitted || file.added + file.deleted > 0) && <span className={css.counts}><span>+{file.added}</span><span>−{file.deleted}</span></span>}
      </label>)}
    </div>
    <div className={css.detail}>
      {summary.origin.kind === 'turn' && summary.origin.rebuilt && <div>{t('changes.rebuilt')}</div>}
      {!files.some(selectable) ? t('changes.none', { reasons }) : <>
        {blocked.length > 0 && <>{t('changes.skipped', { reasons })} </>}
        {crowded && <>{t('changes.limitHint')} </>}
        {!model ? t('changes.model-unavailable') : t('changes.send', { model: modelLabel(model, groups) })}
        {selected.size < total && <> {t('changes.names')}</>}
      </>}
    </div>
    {over && <div className={css.over} role="status">{t('changes.over')}</div>}
    <div className={css.footer}>
      <span>{t('changes.selected', { selected: selected.size, total })}<span className={css.lines} data-over={over || undefined}>
        {' · '}{t('changes.lines', { used: number(lines), limit: number(CHANGES_LIMIT.lines) })}</span></span>
      <Button variant="primary" size="sm" disabled={!model || selected.size === 0 || over}
        onClick={() => start(files.filter(file => selected.has(file.index)).map(file => file.index))}>
        {t(again ? 'changes.again' : 'changes.start')}
      </Button>
    </div>
  </div>
}

type State = { phase: 'ready' | 'loading' | 'starting' | 'gone' }
  | { phase: 'picker'; summary: ChangeSummary; message?: string; initial?: number[] | undefined }
  | { phase: 'failed'; message: string; pick: boolean; manual?: string | undefined }

/** Nothing reads a comparison or starts a model on mount, a feed update, or reconnection. */
export default function ChangeRow({ sessionId, changeSeq, summary, explain, uncertain, useTopics, useTopicModel, useProjection,
  useModels, useDocumentPortal, locale, open }: ChangeProps & { changeSeq: number }) {
  const t = locale(dictionaries)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const saved = useRef<Set<string> | undefined>(undefined)
  const portal = useDocumentPortal()
  const directory = useModels(state => state)
  const model = recipient(useTopicModel(value => value), useProjection('modelSelection'), directory)
  const key = `${sessionId}:${changeSeq}`
  const previous = useTopics(snapshot => previousLecture(snapshot.topics.topics, changeSeq))
  const [state, set] = useState<State>(() => uncertain.has(key)
    ? { phase: 'failed', message: t('changes.uncertain'), pick: false } : { phase: 'ready' })
  const busy = state.phase === 'loading' || state.phase === 'starting'
  const expanded = state.phase === 'picker'
  const close = () => {
    set({ phase: 'ready' })
    trigger.current?.focus()
  }
  const escape = (event: KeyboardEvent<HTMLElement>) => {
    if (!expanded || event.key !== 'Escape' || event.nativeEvent.isComposing) return
    event.preventDefault()
    event.stopPropagation()
    close()
  }
  const origin = { kind: 'turn', seq: changeSeq } as const
  const send = async (input: ExplainInput, changes?: ChangeSummary) => {
    set({ phase: 'starting' })
    let result: ExplainResult
    try {
      result = await explainOnce(uncertain, key, explain, input)
    } catch (_unconfirmed) {
      set({ phase: 'failed', message: t('changes.uncertain'), pick: false })
      return
    }
    if (!result.accepted) {
      if (result.reason === 'gone') return set({ phase: 'gone' })
      if (result.reason === 'changed') return void load(true, selectedPaths(changes, input.files))
      const message = result.reason !== 'nothing' ? t(`changes.${result.reason}`) : !result.omitted ? t('changes.empty')
        : result.omitted === 'limit' ? t('changes.tooMany') : t('changes.excluded', { reason: t(`changes.${result.omitted}`) })
      if (result.reason === 'nothing' && changes) set({ phase: 'picker', message, summary: changes, initial: input.files })
      else set({ phase: 'failed', message, manual: result.topicId, pick: input.files !== undefined })
      return
    }
    saved.current = undefined
    set({ phase: 'ready' })
    open(result.topicId)
  }
  const start = (changes: ChangeSummary, files?: number[]) => {
    if (changes.origin.kind !== 'turn') return
    void send({ sourceId: sessionId, origin, requestId: newId(), title: t('changes.title', { turn: changes.origin.turn }),
      ...files === undefined ? {} : { files, rebuilt: changes.origin.rebuilt === true } }, changes)
  }
  const load = async (pick: boolean, preserve?: Set<string>) => {
    set({ phase: 'loading' })
    try {
      const changes = await summary({ sourceId: sessionId, origin })
      const paths = preserve ?? saved.current
      if (changes.state === 'gone') set({ phase: 'gone' })
      else if (changes.origin.kind !== 'turn' || changes.origin.seq !== changeSeq) set({ phase: 'failed', message: t('changes.failed'), pick })
      else if (paths) set({ phase: 'picker', summary: changes, ...preserve ? { message: t('changes.changed') } : {},
        initial: changes.files.filter(file => selectable(file) && paths.has(file.path)).map(file => file.index) })
      else if (pick || needsPicker(changes)) set({ phase: 'picker', summary: changes })
      else start(changes)
    } catch (error: unknown) {
      set({ phase: 'failed', message: t('notice.actionFailed', { message: failureReason(t, error) }), pick })
    }
  }
  const main = () => {
    if (state.phase === 'failed') {
      if (state.manual) return open(state.manual)
      const retry = uncertain.get(key)
      return retry ? void send(retry) : void load(state.pick)
    }
    if (previous) return open(previous.topicId)
    if (!expanded) void load(false)
  }
  const label = state.phase === 'failed' ? t(state.manual ? 'changes.manual' : 'changes.retry')
    : state.phase === 'loading' ? t('changes.loading') : state.phase === 'starting' ? t('changes.starting')
      : previous ? t((previous.turns ?? 0) === 0 && !previous.running ? 'changes.manual' : 'changes.open') : t('changes.explain')
  const hint = model ? t('changes.recipient', { model }) : t('changes.unknown')
  const direct = !previous && state.phase === 'ready'
  const button = <button type="button" className={css.go} disabled={busy || (expanded && !previous)} onClick={main}
    aria-description={direct ? hint : undefined}><CiterIcon size={22} /><span>{label}</span></button>
  if (state.phase === 'gone') return <div className={css.card} data-citeciter-changes={changeSeq}>
    {previous && <div className={css.row}>{button}</div>}
    <div className={css.gone} role="status">{t('changes.gone')}</div>
  </div>
  return <div className={css.card} data-citeciter-changes={changeSeq} aria-busy={busy}>
    <div className={css.row}>
      {direct ? <Tooltip label={hint} portal={portal} side="top">{button}</Tooltip> : button}
      <button type="button" className={css.pick} ref={trigger} aria-expanded={expanded} aria-controls={expanded ? id : undefined}
        disabled={uncertain.has(key)} aria-disabled={busy} onKeyDown={escape} onClick={() => {
          if (busy) return
          if (expanded) close()
          else void load(true)
        }}>
        {t('changes.pick')}<ChevronDownIcon />
      </button>
    </div>
    {'message' in state && state.message && <div className={css.error} role="alert">{state.message}</div>}
    {state.phase === 'picker' && <Picker id={id} summary={state.summary} groups={directory?.groups} initial={state.initial} again={!!previous} t={t}
      escape={escape} remember={indexes => { saved.current = selectedPaths(state.summary, indexes) }} start={files => start(state.summary, files)} />}
  </div>
}
