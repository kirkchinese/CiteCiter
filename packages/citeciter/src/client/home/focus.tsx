/** The first visible landing owns onboarding for this visit. Explicit editing is always available. */
import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { FocusCard, type ProfileClient } from '../profile/index.tsx'

type Landing = 'list' | 'topic'
const first = new WeakMap<ProfileClient, Landing>()

export function WorkspaceFocus({ profile, t, landing, visible }: {
  profile: ProfileClient; t: TranslateNS<'citeciter'>; landing: Landing; visible: boolean
}) {
  const { editing } = useSyncExternalStore(profile.state.subscribe, profile.state.getSnapshot)
  const [owner, setOwner] = useState(first.get(profile))
  useLayoutEffect(() => {
    if (!visible) return
    if (!first.has(profile)) first.set(profile, landing)
    setOwner(first.get(profile))
  }, [profile, landing, visible])
  if (!visible || (!editing && owner !== landing)) return null
  return <FocusCard profile={profile} t={t} />
}
