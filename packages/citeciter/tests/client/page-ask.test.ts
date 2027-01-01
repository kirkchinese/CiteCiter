/// <reference types="node" />
/** The home's ask field in a home where DSH has no session yet: the question is sent, or stays with the reason. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALONE } from '../../src/client/page/contract.ts'
import { navigation } from '../../src/client/page/navigation.ts'
import { createSeat, type SeatWorkspaces } from '../../src/client/page/seat.ts'
import { createPageStore } from '../../src/client/page/store.ts'

function feed<T>(first: T) {
  let now = first
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => now,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    set: (next: T) => { now = next; for (const listener of [...listeners]) listener() },
    get watched() { return listeners.size },
  }
}

interface Setup {
  readonly phase?: 'pending' | 'ready'
  readonly sessions?: readonly string[]
  readonly workspaces?: readonly { workspaceId: string; createdAt: string }[]
  readonly makesDefault?: boolean
  readonly refuses?: string
  readonly composerFails?: string
  readonly waitMs?: number
}

/** DSH's lists and services as the page sees them, with a log of what Citer asked for. */
function dsh({ phase = 'ready', sessions = [], workspaces = [], makesDefault = true, refuses, composerFails, waitMs }: Setup) {
  const log: string[] = [], notices: string[] = []
  const rows = feed({ phase, ids: sessions }), folders = feed({ phase, items: workspaces })
  const service: SeatWorkspaces = {
    list: folders,
    initializeDefault: () => {
      log.push('default folder')
      if (!makesDefault) return Promise.resolve(undefined)
      const made = { workspaceId: 'default', createdAt: '2027-01-01T00:00:00Z' }
      folders.set({ ...folders.getSnapshot(), items: [made] })
      return Promise.resolve(made)
    },
  }
  const seat = createSeat({
    find: () => rows.getSnapshot().ids[0], sessions: rows, workspaces: () => service,
    navigation: () => ({
      connectWorkspace: async (id) => {
        log.push(`session in ${id}`)
        await Promise.resolve()
        if (refuses !== undefined) throw new Error(refuses)
        rows.set({ ...rows.getSnapshot(), ids: [`new-${id}`] })
        return `new-${id}`
      },
    }),
  }, waitMs)
  const deps = {
    ctx: {
      remote: { citeciter: {} },
      sessions: { binding: (id: string) => ({ ctx: { id } }) },
      conversation: { input: { for: ({ id }: { id: string }) => ({ submit: () => { log.push(`send in ${id}`) } }) } },
    },
    store: createPageStore({ getItem: () => null, setItem: () => {} }),
    controller: {
      notify: (text: string) => { notices.push(text) },
      compose: ({ sourceId, standalone, prompt }: { sourceId: string; standalone?: true; prompt: string }, say: (text: string) => void) => {
        log.push(`Topic of ${sourceId}${standalone ? ', alone' : ''}: ${prompt}`)
        if (composerFails !== undefined) say(composerFails)
        return Promise.resolve(composerFails === undefined ? 'topic' : undefined)
      },
    },
    feeds: { get: () => ({ getSnapshot: () => ({ topics: { topics: [] } }) }) },
  }
  const t = (key: string, words?: Record<string, string>) => [key, ...Object.values(words ?? {})].join(' ')
  const nav = navigation(deps as unknown as Parameters<typeof navigation>[0], t as unknown as Parameters<typeof navigation>[1], () => undefined, seat)
  return { nav, log, notices, rows, folders }
}

test('the first question is sent when opening Citer cancelled DSH\'s own first session', async () => {
  // What DSH leaves: its default folder, and no session in it.
  const { nav, log, notices } = dsh({ workspaces: [{ workspaceId: 'default', createdAt: '2027-01-01T00:00:00Z' }] })
  assert.equal(await nav.ask(ALONE, 'Why?'), undefined)
  assert.deepEqual(log, ['session in default', 'Topic of new-default, alone: Why?', 'send in topic'])
  assert.deepEqual(notices, [])
})

test('without any workspace DSH makes its default folder first; a second question makes nothing new', async () => {
  const { nav, log } = dsh({})
  assert.equal(await nav.ask(ALONE, 'Why?'), undefined)
  assert.deepEqual(log, ['default folder', 'session in default', 'Topic of new-default, alone: Why?', 'send in topic'])
  await nav.ask(ALONE, 'And then?')
  assert.deepEqual(log.slice(4), ['Topic of new-default, alone: And then?', 'send in topic'])
})

test('a question asked while DSH still loads its lists waits for them and takes the session that is there', async () => {
  const { nav, log, rows, folders } = dsh({ phase: 'pending' })
  const asked = nav.ask(ALONE, 'Why?')
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(log, [])
  folders.set({ phase: 'ready', items: [{ workspaceId: 'w', createdAt: '2027-01-01T00:00:00Z' }] })
  rows.set({ phase: 'ready', ids: ['theirs'] })
  assert.equal(await asked, undefined)
  assert.deepEqual(log, ['Topic of theirs, alone: Why?', 'send in topic'])
  assert.deepEqual([rows.watched, folders.watched], [0, 0], 'nothing keeps listening')
})

test('the newest workspace gets the session, and two requests at once share it', async () => {
  const { nav, log } = dsh({ workspaces: [{ workspaceId: 'old', createdAt: '2026-01-01T00:00:00Z' }, { workspaceId: 'new', createdAt: '2026-06-01T00:00:00Z' }] })
  await Promise.all([nav.ask(ALONE, 'One?'), nav.ask(ALONE, 'Two?')])
  assert.deepEqual(log.filter(line => line.startsWith('session')), ['session in new'])
})

test('a question that cannot be sent resolves the reason, for the field that still holds it', async () => {
  const none = dsh({ makesDefault: false })
  assert.equal(await none.nav.ask(ALONE, 'Why?'), 'page.noConversation')
  const refused = dsh({ refuses: 'disk full' })
  assert.equal(await refused.nav.ask(ALONE, 'Why?'), 'page.noSession disk full')
  const composer = dsh({ sessions: ['s'], composerFails: 'busy' })
  assert.equal(await composer.nav.ask(ALONE, 'Why?'), 'busy')
  // The timer of an abort signal alone does not keep Node running.
  const awake = setInterval(() => {}, 1000)
  const slow = dsh({ phase: 'pending', waitMs: 10 })
  assert.equal(await slow.nav.ask(ALONE, 'Why?'), 'page.stillLoading')
  clearInterval(awake)
  assert.deepEqual([slow.rows.watched, slow.folders.watched], [0, 0])
  for (const { notices, log } of [none, refused, composer, slow]) {
    assert.deepEqual(notices, [], 'said once, at the field')
    assert.ok(!log.some(line => line.startsWith('send')))
  }
})
