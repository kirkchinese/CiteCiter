import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { writeFileAtomic } from '../catalog.ts'
import { fileSize } from '../reader/files.ts'

const offset = z.int().nonnegative()
const row = z.looseObject({ type: z.string(), seq: offset, time: offset, data: z.looseObject({ turn: z.int().positive().optional() }),
  sourceEventSeqs: z.array(offset).optional(),
  surfaceOp: z.union([z.literal('append'), z.strictObject({ op: z.literal('replace'), startSeq: offset, endSeq: offset })]).optional(),
})
// Only these v3 event families have no other internal seq references. In particular, never guess at coordinates
// inside a compaction, developer header, replay, packed range, title or unknown plugin event.
const safeSuffix = new Set(['turn/start', 'step/start', 'step/end', 'turn/end', 'agent/inbox/spliced', 'session/end-seed',
  'user/message', 'assistant/message', 'system/message', 'request/header', 'tool/call', 'tool/result'])

/**
 * Repair one known v3 crash signature, only on a private, uncompressed staging copy already refused by DSH.
 * An unsuccessful step ended, the host lost its turn/end, then accepted a new inbox item and the next sequential
 * turn. Keep every original event and timestamp. DSH must still admit, migrate and verify the whole adjusted log.
 */
export async function repairInterruptedTurn(path: string, signal: AbortSignal) {
  await fileSize(path, 64 * 1024 * 1024)
  const text = await readFile(path, { encoding: 'utf8', signal })
  if (!text.endsWith('\n')) throw new Error('Incomplete v3 artifact')
  const [header, ...lines] = text.slice(0, -1).split('\n')
  z.object({ type: z.literal('session'), version: z.literal(3), isSeeded: z.literal(false) }).parse(JSON.parse(header!))
  const events = lines.map(line => row.parse(JSON.parse(line)))
  let open: number | undefined
  let repair: { kind: 'interrupted'; seq: number; turn: number } | undefined
  for (const [index, event] of events.entries()) {
    if (event.seq !== index) throw new Error('Non-contiguous v3 sequence')
    if (event.type === 'turn/end') open = undefined
    if (event.type !== 'turn/start') continue
    if (open !== undefined) {
      const previous = events[index - 2]
      if (repair || event.data.turn !== open + 1 || events[index - 1]?.type !== 'agent/inbox/spliced' ||
        previous?.type !== 'step/end' || previous.data.turn !== open || events[index - 3]?.type !== 'assistant/attempt') {
        throw new Error('Ambiguous interrupted v3 turn')
      }
      repair = { kind: 'interrupted', seq: index - 1, turn: open }
    }
    open = event.data.turn
  }
  if (!repair) throw new Error('No recoverable v3 gap')
  const { seq, turn } = repair
  const shift = (n: number) => n >= seq ? n + 1 : n
  for (const event of events.slice(seq)) {
    if (!safeSuffix.has(event.type) || Object.keys(event.data).some(key => /seq/iu.test(key))) throw new Error('Unknown v3 event coordinates')
    event.seq++
    if (event.sourceEventSeqs) event.sourceEventSeqs = event.sourceEventSeqs.map(shift)
    if (event.surfaceOp && event.surfaceOp !== 'append') {
      event.surfaceOp.startSeq = shift(event.surfaceOp.startSeq)
      event.surfaceOp.endSeq = shift(event.surfaceOp.endSeq)
    }
  }
  events.splice(seq, 0, { type: 'turn/end', seq, time: events[seq - 1]!.time, data: { turn, reason: { kind: 'interrupted' } } })
  signal.throwIfAborted()
  await writeFileAtomic(path, [header, ...events.map(event => JSON.stringify(event)), ''].join('\n'))
  return repair
}
