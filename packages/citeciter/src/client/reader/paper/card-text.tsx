/** Card text through the host's Markdown, with each inline formula kept on one line with its punctuation. */
import { useLayoutEffect, useRef } from 'react'
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { glueFormulas } from '../../ui/glue.ts'
import css from './paper.module.css'

type Labels = Parameters<typeof MarkdownText>[0]['labels']

/**
 * The glue moves rendered nodes, so the host renderer must never update them in place: any change of text or labels
 * mounts a fresh copy under a new key, and the glue runs again on it.
 */
export function CardText({ text, labels }: { text: string; labels: Labels }) {
  const root = useRef<HTMLDivElement>(null)
  const version = useRef({ text, labels, key: 0 })
  if (version.current.text !== text || version.current.labels !== labels) version.current = { text, labels, key: version.current.key + 1 }
  const key = version.current.key
  useLayoutEffect(() => { if (root.current) glueFormulas(root.current, css.glue!) }, [key])
  return <div ref={root} className={css.cardText}><MarkdownText key={key} text={text} labels={labels} variant="compact" /></div>
}
