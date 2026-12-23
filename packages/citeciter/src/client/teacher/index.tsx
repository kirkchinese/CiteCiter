/** Source-only review offer. Closing the last Citer tab, leaving the source or disabling the setting drops the watch. */
import { useEffect, useState } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { DOC_TAB_KIND, HOME_TAB_KIND, TOPIC_TAB_KIND } from '../../shared/addresses.ts'
import type { TeacherFrame, TeacherMarker } from '../../shared/teacher.ts'
import type { SyncedFields } from '../controller.ts'
import type { CiterClientHost } from '../host-seams.ts'
import { teacherEn, teacherZh } from './locale.ts'
import { readSettings } from '../settings/values.ts'
import { Button, Dialog } from '../ui/controls.tsx'
import css from './teacher.module.css'

interface TeacherInjected {
  hooks: {
    mounted: Context['sidebarRight']['mounted']
    openTabs: Context['sidebarRight']['openTabs']
    settings: ConfigForm<unknown>
  }
  enabled(): boolean
  watch(sourceId: string, receive: (frame: TeacherFrame) => void): () => void
  draft(sourceId: string, marker: TeacherMarker, prompt: string, title: string): Promise<boolean>
}

type Props = PropsRuntime<'conversation.composer.dock'> & InjectFace<TeacherInjected> & PropsLocale<'citeciterTeacher'>
const TAB_KINDS = new Set([HOME_TAB_KIND, TOPIC_TAB_KIND, DOC_TAB_KIND, 'citeciter-board'])
const BUDGET = 6144

function TeacherDock(props: Props) {
  const { useMounted, useSessions, sessionId } = props
  const mounted = useMounted(id => id === sessionId)
  const source = useSessions(state => {
    const row = state.byId[sessionId]
    return !!row && row.origin !== 'side' && row.origin !== 'subagent'
  })
  return mounted && source ? <SourceDock key={sessionId} {...props} /> : null
}

function SourceDock(props: Props) {
  const { sessionId, useOpenTabs, useSettings, enabled } = props
  const open = useOpenTabs(tabs => tabs.some(tab => tab.sessionId === sessionId && TAB_KINDS.has(tab.kind)))
  const on = useSettings(form => form.status === 'ready' ? readSettings(form.value).teacherMarkers : enabled())
  return open && on ? <Review {...props} /> : null
}

function Review({ sessionId, useDocumentPortal, watch, draft, t }: Props) {
  const portal = useDocumentPortal()
  const [markers, setMarkers] = useState<TeacherMarker[]>([])
  const [selected, select] = useState<string>()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => watch(sessionId, frame => {
    if (frame.type === 'baseline') {
      setMarkers(frame.markers)
      select(undefined)
    } else if (frame.type === 'remove') setMarkers(old => old.filter(item => item.id !== frame.id))
    else setMarkers(old => [frame.marker, ...old.filter(item => item.id !== frame.marker.id)])
  }), [sessionId, watch])
  const newest = markers[0]
  if (!newest) return null
  const marker = markers.find(item => item.id === selected)
  const reason = (item: TeacherMarker) => t(`teacher.${item.reason}`, { subject: item.subject })
  const prompt = t('teacher.prompt')
  const preview = marker ? `${marker.quote.replace(/^/gmu, '> ')}\n\n${prompt}` : ''
  const bytes = new TextEncoder().encode(preview).length
  const choose = (id?: string) => { setFailed(false); select(id) }
  const dismiss = () => {
    choose(undefined)
    setMarkers(old => old.filter(item => item.id !== selected))
  }
  const add = async () => {
    if (!marker || pending || bytes > BUDGET) return
    setPending(true)
    try {
      if (await draft(sessionId, marker, prompt, reason(marker))) dismiss()
      else setFailed(true)
    } catch (_draftFailed) {
      setFailed(true)
    } finally { setPending(false) }
  }
  return (
    <>
      <button className={css.offer} type="button" aria-haspopup="dialog" data-citeciter-review=""
        onClick={() => choose(newest.id)}>{t('teacher.review', { count: markers.length })}</button>
      <Dialog open={selected !== undefined} portal={portal} title={t('teacher.title')} closeLabel={t('teacher.close')}
        onClose={() => { if (!pending) choose() }} footer={(
          <>
            <Button disabled={!marker || pending} onClick={dismiss}>{t('teacher.dismiss')}</Button>
            <Button variant="primary" disabled={!marker || pending || bytes > BUDGET} onClick={() => { void add() }}>{t('teacher.draft')}</Button>
          </>
        )}>
        <div className={css.list}>
          {markers.map(item => (
            <button key={item.id} type="button" aria-pressed={item.id === selected} className={css.row}
              disabled={pending} onClick={() => choose(item.id)}>
              <span>{reason(item)}</span>
              <small>{item.seqs.map(seq => `#${seq}`).join(' · ')}</small>
            </button>
          ))}
        </div>
        {marker ? <>
          <pre className={css.preview} data-citeciter-review-preview="">{preview}</pre>
          <p className={css.hint}>{t('teacher.size', { bytes, limit: BUDGET })}</p>
        </> : <p>{t('teacher.expired')}</p>}
        {failed && <p role="alert">{t('teacher.failed')}</p>}
      </Dialog>
    </>
  )
}

/** Inject snapshots and draft-only verbs; the component has no service or send access. */
export function registerTeacher(ctx: Context, host: CiterClientHost, config: SyncedFields): void {
  ctx.effect(() => ctx.locale.register('citeciterTeacher', { zh: teacherZh, en: teacherEn }), 'citeciter: teacher dictionary')
  ctx.inject(['configForms'], scope => {
    const { mounted, openTabs } = scope.sidebarRight
    const settings = scope.configForms.get<unknown>('citeciter')
    const injected: TeacherInjected = {
      hooks: { mounted, openTabs, settings },
      enabled: () => config.teacherMarkers?.get() === true,
      watch(sourceId, receive) {
        const stream = scope.remote.$stream<TeacherFrame>({
          name: `citeciter teacher ${sourceId}`,
          open: signal => scope.remote.citeciter.teacher({ sourceId }, signal),
          ended: () => new Error('Teacher watch closed'),
        })
        let active = true
        const pump = async () => {
          try {
            for await (const item of stream) {
              if (!active) return
              if (item.value.type === 'baseline') item.accept()
              receive(item.value)
            }
          } catch (error: unknown) {
            if (active) scope.logger('citeciter').warn('teacher watch ended: %s', error)
          } finally {
            if (active) receive({ type: 'baseline', markers: [] })
          }
        }
        void pump()
        return () => { active = false; void stream.dispose() }
      },
      async draft(sourceId, marker, prompt, title) {
        if (mounted.getSnapshot() !== sourceId) return false
        const result = await scope.remote.citeciter.prepare({
          sourceId, target: 'active', title: title.slice(0, 60), evidence: { kind: 'teacher', markerId: marker.id },
        })
        if (!result.ok || result.value.draft?.quote !== marker.quote || mounted.getSnapshot() !== sourceId) return false
        return (await host.draft({ sourceId, topicId: result.value.topicId, quote: marker.quote, prompt })).ok
      },
    }
    scope.slots.inject('conversation.composer.dock', () => scope.slots.register({
      name: 'conversation.composer.dock', id: 'citeciter.teacher', order: 2, locale: 'citeciterTeacher', inject: () => injected,
    }, TeacherDock))
  })
}
