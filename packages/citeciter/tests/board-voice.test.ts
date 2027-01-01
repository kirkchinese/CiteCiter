import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SpeechNarration } from '../src/client/board/speech.ts'
import { claimVoice, releaseVoice } from '../src/client/voice.ts'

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

/** An audio output that is always running and plays nothing. */
function silentAudio(): AudioContext {
  const node = { buffer: null, playbackRate: { value: 1 }, connect() {}, start() {}, stop() {}, disconnect() {} }
  return {
    state: 'running', destination: {}, resume: async () => undefined, close: async () => undefined,
    createBuffer: (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => node,
  } as unknown as AudioContext
}

test('narration that starts takes the window\'s voice, and a reading started later pauses the board', async () => {
  let paused = 0
  const speech = new SpeechNarration({
    async *speak() { yield { type: 'format', encoding: 'pcm-s16le', sampleRate: 24_000 }; yield { type: 'audio', data: 'AAAAAAAA' } },
  }, 'topic', () => undefined, silentAudio, () => { paused++ })
  speech.setEnabled(true, true)
  const narration = await speech.prepare({ scene: 0, sceneId: 's1', beat: 'b1', index: 0, text: 'Hello', cues: [] }, new AbortController().signal)
  assert.ok(narration)
  narration.start(0, 1)
  const reading = {}
  claimVoice(reading, () => {})
  assert.equal(paused, 1)
  releaseVoice(reading)
  narration.start(0, 1)
  speech.quiet()
  claimVoice(reading, () => {})
  assert.equal(paused, 1, 'a board that stopped playing is not paused again')
  releaseVoice(reading)
  speech.dispose()
})

test('a board that goes on without its voice is not paused by a reading', async () => {
  let paused = 0, broken = false
  const speech = new SpeechNarration({
    async *speak() {
      if (broken) { yield { type: 'failed', code: 'quota', message: '' }; return }
      yield { type: 'format', encoding: 'pcm-s16le', sampleRate: 24_000 }
      yield { type: 'audio', data: 'AAAAAAAA' }
    },
  }, 'topic', () => undefined, silentAudio, () => { paused++ })
  const beat = { scene: 0, sceneId: 's1', beat: 'b1', index: 0, text: 'Hello', cues: [] }, signal = new AbortController().signal
  const reading = {}
  const read = (): void => { claimVoice(reading, () => {}); releaseVoice(reading) }

  speech.setEnabled(true, true)
  const first = await speech.prepare(beat, signal)
  assert.ok(first)
  first.start(0, 1)
  speech.setEnabled(false, true)
  read()
  assert.equal(paused, 0, 'the voice was switched off while the lecture went on')

  speech.setEnabled(true, true)
  const second = await speech.prepare(beat, signal)
  assert.ok(second)
  first.start(0, 1)
  broken = true
  assert.equal(await speech.prepare(beat, signal), null)
  assert.equal(speech.status.state, 'failed')
  read()
  assert.equal(paused, 0, 'a later beat could not be spoken')
  second.start(0, 1)
  read()
  assert.equal(paused, 0, 'the last beat that was ready takes the voice no more')
  speech.dispose()
})
