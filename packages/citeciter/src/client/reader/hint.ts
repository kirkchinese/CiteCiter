/** A reader hint applies once (`ReaderHint.used`). Pure, so tests can read the rule. */
import type { ReaderHint } from './index.tsx'

/** The hint, unless the tab already applied it. */
export function fresh(hint: ReaderHint | undefined): ReaderHint | undefined {
  return hint?.used ? undefined : hint
}

/** The hint to apply now, marked as applied: a later call, or the tab shown again, gets nothing. */
export function takeHint(hint: ReaderHint | undefined): ReaderHint | undefined {
  const value = fresh(hint)
  if (value) value.used = true
  return value
}
