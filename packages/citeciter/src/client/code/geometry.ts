import type { DiffRow } from './diff.ts'

export const ROW = 20

/** A card that can't clear the target goes into a separate bottom row, never on top of the code. */
export function placeCard(height: number, card: number, top: number, bottom: number, narrow: boolean) {
  const gap = 28
  if (!narrow && top >= 0 && bottom <= height) {
    if (height - bottom >= card + gap + 8) return { dock: false, y: bottom + gap, line: bottom, above: false }
    if (top >= card + gap + 8) return { dock: false, y: top - gap - card, line: top, above: true }
  }
  return { dock: true, y: height - card, line: bottom, above: false }
}

/** One band per occupied pixel at most, with both change flags retained even at high compression. */
export function mapBands(rows: readonly DiffRow[], height: number) {
  const scale = Math.min(4, height / Math.max(1, rows.length))
  const bands: { y: number; width: number; add: boolean; remove: boolean }[] = []
  rows.forEach((row, i) => {
    const y = Math.floor(i * scale)
    let band = bands.at(-1)
    if (!band || band.y !== y) {
      band = { y, width: 0, add: false, remove: false }
      bands.push(band)
    }
    band.width = Math.max(band.width, Math.min(72, Math.max(row.old?.text.length ?? 0, row.new?.text.length ?? 0)))
    band.add ||= row.new?.kind === 'add'
    band.remove ||= row.old?.kind === 'remove'
  })
  return { scale, bands, thickness: Math.max(1, Math.floor(scale * 0.65)) }
}
