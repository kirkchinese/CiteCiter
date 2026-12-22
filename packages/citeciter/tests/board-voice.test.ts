import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SpeechNarration } from '../src/client/board/speech.ts'

test('voice autoplay unlocks only after activation; a suspended context never spends speech credit', async () => {
  let state: AudioContextState = 'suspended'
  let requests = 0
  const speech = new SpeechNarration({
    async *speak() { requests++; yield { type: 'failed', code: 'no-provider', message: 'missing' } },
  }, 'topic', () => undefined, () => ({
    get state() { return state }, resume: async () => undefined, close: async () => undefined,
  } as AudioContext))
  const beat = { scene: 0, sceneId: 's1', beat: 'b1', index: 0, text: 'Hello', cues: [] }
  const signal = new AbortController().signal
  speech.setEnabled(false, true)
  assert.equal(speech.status.state, 'off')
  speech.setEnabled(true, false)
  assert.equal(speech.status.state, 'blocked')
  speech.unlock()
  assert.equal(speech.status.state, 'blocked')
  await speech.prepare(beat, signal)
  assert.equal(requests, 0)
  state = 'running'
  speech.unlock()
  assert.equal(speech.active, true)
  await speech.prepare(beat, signal)
  assert.equal(requests, 1)
  assert.deepEqual(speech.status, { state: 'failed', code: 'no-provider', message: 'missing' })
  speech.setEnabled(false, false)
  speech.setEnabled(true, true)
  assert.equal(speech.active, true)
  speech.dispose()
})
