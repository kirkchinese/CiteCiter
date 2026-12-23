import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { Config } from '../src/host/settings.ts'
import { ENTRY_KEYS, readEntries } from '../src/client/entries.ts'
import { BOARD_SPEEDS, DEFAULT_SETTINGS, modelGroups, readSettings, retentionMs } from '../src/client/settings/values.ts'
import { BOARD_SPEEDS as TRANSPORT_SPEEDS } from '../src/client/board/board-model.ts'
import { styleChange } from '../src/client/profile/preferences.ts'
import { editQueue } from '../src/client/settings/edit-queue.ts'
import { markdown, readProfile } from '../src/shared/profile.ts'
import { openingPlacement } from '../src/client/board/board-placement.ts'

test('a profile row saved by Citer 0.9 still resolves the data root', () => {
  // The profile row replaces the bundle's config wholesale, so only these legacy keys reach the schema.
  const legacy = { showPet: false, updateNotifications: false }
  const config = (Config as unknown as (value: unknown) => Config)(legacy)
  assert.ok(config.root.endsWith(join('citeciter', 'v1')), config.root)
})

test('an explicit data root wins over the default', () => {
  const config = (Config as unknown as (value: unknown) => Config)({ root: join('X:', 'citer') })
  assert.equal(config.root, join('X:', 'citer'))
})

test('every user-facing Host field has a write path in the Citer settings page', async () => {
  const paths = ['settings/settings-page.tsx', 'profile/index.tsx']
  const page = (await Promise.all(paths.map(path => readFile(new URL(`../src/client/${path}`, import.meta.url), 'utf8')))).join('\n')
  const controls = new Set([...page.matchAll(/\bset\('([a-zA-Z]+)',/gu)].map(match => match[1]))
  if (page.includes('writeEntry(key, enabled)')) controls.add('entries')
  if (page.includes('editPresets(change)')) controls.add('presets')
  const fields = (Config as unknown as (input: unknown) => Config)({})
  const expected = new Set([...Object.keys(fields), ...Object.keys(DEFAULT_SETTINGS)])
  expected.delete('root') // Private persistence mount, not a preference.
  assert.deepEqual([...expected].filter(key => !controls.has(key)), [])
  assert.deepEqual([...controls].filter(key => key !== undefined && !expected.has(key)), [])
})

test('upgrading keeps all entry points enabled and the existing placement, learning and destination defaults', () => {
  const value = readSettings({ questions: 'bad', lectureLength: 'bad', askTarget: false, boardPlacement: 3, profileUpdates: 'false' })
  assert.deepEqual(value, DEFAULT_SETTINGS)
  assert.deepEqual(ENTRY_KEYS, ['selection', 'reply', 'header', 'panel', 'file'])
  assert.deepEqual(readEntries({ reply: false, file: 'no' }), { selection: true, reply: false, header: true, panel: true, file: true })
  const options = { questions: 'none', lectureLength: 'short', askTarget: 'new', boardPlacement: 'float', profileUpdates: false }
  assert.deepEqual(readSettings(options), { ...DEFAULT_SETTINGS, ...options })
  assert.deepEqual(openingPlacement('auto', false), { preferNewPane: true, adjust: true })
  assert.deepEqual(openingPlacement('float', false), { destination: 'float', adjust: false })
  assert.equal(openingPlacement('float', true).destination, undefined)
})

test('two entry toggles before the first acknowledgement retain both changes', async () => {
  let entries = readEntries({})
  const first = Promise.withResolvers<void>()
  const edit = editQueue(() => entries, async next => { await first.promise; entries = next; return true })
  const header = edit(current => ({ ...current, header: false }))
  const reply = edit(current => ({ ...current, reply: false }))
  first.resolve()
  await Promise.all([header, reply])
  assert.equal(entries.header, false)
  assert.equal(entries.reply, false)
})

test('a preset delivery change applies to the confirmed label after its blur request', async () => {
  let rows = [{ id: 'one', label: 'Original', delivery: 'draft' }]
  const first = Promise.withResolvers<void>()
  const edit = editQueue(() => rows, async next => { await first.promise; rows = next; return true })
  const blur = edit(current => current.map(row => ({ ...row, label: 'Edited' })))
  const delivery = edit(current => current.map(row => ({ ...row, delivery: 'send' })))
  first.resolve()
  await Promise.all([blur, delivery])
  assert.deepEqual(rows, [{ id: 'one', label: 'Edited', delivery: 'send' }])
})

test('the DSH model list preserves provider-qualified model ids, even with a slash in the model name', () => {
  const catalog = { groups: [{ id: 'local', name: 'Local', models: [{ id: 'foo/model', name: 'Model' }, null] }, null] }
  assert.deepEqual(modelGroups(catalog), [{ name: 'Local', options: [{ value: 'local/foo/model', label: 'Model' }] }])
  assert.deepEqual(modelGroups({ groups: 'unavailable' }), [])
})

test('all playback surfaces include 2× and invalid retention input is not stored', () => {
  assert.equal(BOARD_SPEEDS, TRANSPORT_SPEEDS)
  assert.ok(BOARD_SPEEDS.includes(2))
  assert.equal(readSettings({ boardSpeed: 2 }).boardSpeed, 2)
  for (const input of ['', '-1', 'Infinity', 'nan', '3 hours']) assert.equal(retentionMs(input), undefined)
  assert.equal(retentionMs('0'), 0)
  assert.equal(retentionMs('1.25'), 1250)
})

test('style-only saves from first use, settings and Topic profile use only the committed background', () => {
  for (const initial of ['', markdown('profile', 'profile', 'already confirmed', 'engineering')]) {
    const file = { name: 'profile', revision: 'original', text: initial }
    const before = readProfile(initial)
    const change = styleChange(file, 'learning')
    assert.equal(readProfile(change.text).background, before.background)
    assert.equal(readProfile(change.text).focus, 'learning')
    assert.equal(file.text, initial, 'refused save cannot mutate the selected style')
  }
})
