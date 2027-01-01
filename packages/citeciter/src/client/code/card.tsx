import { useLayoutEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react'
import type { CodeEditorProps } from './contract.ts'
import type { Selection } from './diff.ts'
import { useSize } from './size.ts'
import css from './editor.module.css'

function Narration({ text, spoken }: { text: string; spoken: CodeEditorProps['spoken'] }) {
  const share = useSyncExternalStore(spoken.subscribe, spoken.getSnapshot)
  const chars = useMemo(() => Array.from(text), [text])
  const cut = Math.round(chars.length * share)
  return <div className={css.narration}>{chars.slice(0, cut).join('')}<span>{chars.slice(cut).join('')}</span></div>
}

function Sketch({ attach }: { attach: CodeEditorProps['attachSketch'] }) {
  const { ref, width, height } = useSize<HTMLDivElement>()
  const [aspect, setAspect] = useState(1.5)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node || !width || !height) return
    // A worker may take ownership; never reuse a transferred canvas, even on resize.
    const canvas = node.ownerDocument.createElement('canvas')
    node.append(canvas)
    const dpr = Math.min(2, devicePixelRatio || 1)
    const detach = attach(canvas, Math.round(width * dpr), Math.round(height * dpr), {
      transparent: true, resize: setAspect,
    })
    return () => { detach(); canvas.remove() }
  }, [attach, width, height, ref])
  return <div ref={ref} className={css.sketch} aria-hidden="true" style={{ '--aspect': aspect } as CSSProperties} />
}

export function LineActions({ player, selection }: { player: CodeEditorProps; selection: Selection }) {
  const { actions, pause, t } = player
  const { quote, current } = selection
  return <>
    {actions.ask && <button type="button" onClick={() => { pause(); actions.ask?.(quote) }}>{t('ask')}</button>}
    {actions.openFile && (current ? <button type="button" onClick={() => { pause(); actions.openFile?.(current.path, current.line) }}>{t('open')} ↗</button>
      : <small>{t('lineRemoved')}</small>)}
  </>
}

/** Only Narration subscribes to the spoken share. A tick cannot replace the sketch or re-render the code. */
export function Explanation({ player, selection }: { player: CodeEditorProps; selection: Selection | undefined }) {
  const { moment, outline, actions, t } = player
  if (!moment) return null
  const part = outline.parts[moment.part]
  const reason = part?.reason
  const seq = reason?.quoted && actions.openReason ? reason.seq : undefined
  return <>
    <div className={css.title}>{part?.n !== undefined && <span>{part.n}</span>}{moment.shot?.note ?? part?.title}</div>
    <Narration text={moment.text} spoken={player.spoken} />
    {moment.shot?.sketch && <Sketch attach={player.attachSketch} />}
    <div className={css.links}>
      {seq !== undefined && <button type="button" title={reason?.text} onClick={() => { player.pause(); actions.openReason?.(seq) }}>{t('reason')} ↗</button>}
      {selection && <LineActions player={player} selection={selection} />}
    </div>
  </>
}
