import { textMathProvider } from '@citeciter/lecture-engine'
import { LecturePlayer } from '@citeciter/lecture-engine/player'
import { createRenderer } from '@citeciter/lecture-engine/worker'
import workerSource from '@citeciter/lecture-engine/worker-bundle?raw'
import { PICTURE_BYTES, type NotesStarted } from '../../shared/notes.ts'
import { feedCall } from '../board/session.ts'
import type { CiteciterRemoteNamespace } from '../remote.ts'

/** Bound a worker crash without leaving a timer or an abort handler behind a successful frame. */
async function endFrame(player: LecturePlayer, end: number, signal: AbortSignal) {
  const stop = new AbortController()
  const timeout = setTimeout(() => stop.abort(), 15000)
  const lifetime = AbortSignal.any([signal, stop.signal])
  try {
    return await Promise.race([player.capture([Math.max(0, end - 0.01)], 1600, 900),
      new Promise<never>((_, reject) => lifetime.addEventListener('abort', () => reject(lifetime.reason), { once: true }))])
  } finally { clearTimeout(timeout); stop.abort() }
}

/** One committed baseline only. Never play, speak, change the open board or reconnect an export. */
export async function* pictures(remote: CiteciterRemoteNamespace, topicId: string, scenes: NotesStarted['scenes'], signal: AbortSignal) {
  const player = new LecturePlayer()
  const stream = new AbortController()
  try {
    for await (const frame of remote.lecture({ topicId }, AbortSignal.any([signal, stream.signal]))) {
      if (frame.type !== 'baseline') return
      player.load(frame.calls.flatMap(call => feedCall(call) ?? []), frame.legacy)
      break
    }
  } finally { stream.abort() }
  const channel = await createRenderer({ canvas: document.createElement('canvas'), width: 1600, height: 900,
    workerSource, theme: 'chalk', loadMath: async () => textMathProvider })
  try {
    player.attach(channel)
    const timeline = player.timeline()
    for (const [index, { key, title }] of scenes.entries()) {
      signal.throwIfAborted()
      const scene = timeline.scenes[index]
      if (scene?.id !== key || scene.title !== title) continue
      // At the exact boundary the player already shows the following scene.
      const end = timeline.sceneStart[index + 1] ?? timeline.duration
      const frames = await endFrame(player, end, signal)
      const blob = frames[0]
      if (!blob || blob.size > PICTURE_BYTES) continue
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let data = ''
      for (let i = 0; i < bytes.length; i += 32768) data += String.fromCharCode(...bytes.subarray(i, i + 32768))
      yield { scene: key, png: btoa(data), index }
    }
  } finally { player.dispose(); channel.dispose() }
}
