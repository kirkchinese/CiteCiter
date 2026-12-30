import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { newId } from '../../src/client/new-id.ts'

test('an id made in the browser is a v4 UUID the wire schemas accept', () => {
  const ids = Array.from({ length: 200 }, newId)
  for (const id of ids) assert.equal(z.uuidv4().safeParse(id).success, true, id)
  assert.equal(new Set(ids).size, ids.length)
})

// These exist only on https and loopback pages. Citer opened from another machine over plain http must work too.
const SECURE_ONLY = /crypto\.(?:randomUUID|subtle)|navigator\.(?:clipboard|storage|locks|mediaDevices|serviceWorker|wakeLock)/u

test('browser code uses no API that a plain http page lacks', () => {
  const packages = fileURLToPath(new URL('../../../', import.meta.url))
  const roots = ['citeciter/src/client', 'reader/src', 'lecture-engine/src'].map(path => join(packages, path))
  const used = roots.flatMap(root => readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter(name => /\.tsx?$/u.test(name) && !name.endsWith('new-id.ts'))
    .filter(name => SECURE_ONLY.test(readFileSync(join(root, name), 'utf8'))))
  assert.deepEqual(used, [])
})
