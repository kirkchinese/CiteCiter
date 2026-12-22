import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { Config } from '../src/host/settings.ts'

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
