import { useEffect } from 'react'
import type { UseSidebarRightTabInfo } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import { panelTabMode } from '../types.ts'
import { CitePanel, type CitePanelProps } from './CitePanel.tsx'
import mascotUrl from '../assets/citeciter-mascot.png'
import css from './CiterTab.module.css'

/**
 * Citer's workspace as a DSH right-sidebar tab. The sidebar owns placement, splitting, floating,
 * fullscreen and closing; while the tab is on screen Citer counts as open, so the desktop pet
 * steps aside and finished answers are not marked unread. When the user chose Citer's own panel,
 * a deliberately opened tab hands off to that panel instead. Never replay a saved layout as a click.
 */
export function CiterTab(props: CitePanelProps & { readonly useTabInfo: UseSidebarRightTabInfo }) {
  const { useTabInfo, bus, ...panel } = props
  const { visible, actions, navigation } = useTabInfo().tab
  const standalone = panel.useOverlay(value => value.host === 'overlay')
  const mode = panelTabMode(navigation.revision, visible, standalone)
  // Split panes and floating copies can show several Citer tabs; Citer is open while any is visible.
  useEffect(() => mode === 'tab' ? bus.holdTabVisible() : undefined, [mode, bus])
  useEffect(() => {
    if (mode !== 'close' && mode !== 'overlay') return
    actions.close()
    if (mode === 'overlay') bus.setPanelOpen(true)
  }, [mode, actions, bus])
  if (mode === 'close' || mode === 'overlay') return null
  return <CitePanel {...panel} bus={bus} host="tab" tabVisible={mode === 'tab'} />
}

/** The mascot as the guide card and tab icon, at the size DSH draws icons. */
export function CiterIcon({ size = 16, className }: { readonly size?: number | undefined, readonly className?: string | undefined }) {
  return <img className={className === undefined ? css.icon : `${css.icon} ${className}`} src={mascotUrl} alt="" aria-hidden="true" width={size} height={size} draggable={false} />
}
