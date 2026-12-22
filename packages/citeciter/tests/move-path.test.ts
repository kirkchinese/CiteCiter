import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writeFileAtomic } from '../src/host/catalog.ts'
import { movePath } from '../src/host/move-path.ts'

const signal = new AbortController().signal

test('only Windows sharing errors are retried; cancellation and permanent errors propagate', async () => {
  const failure = (code: string) => Object.assign(new Error(code), { code })
  const first = failure('EPERM')
  const failures = [first, failure('EBUSY'), failure('EACCES')]
  let calls = 0
  await movePath('stage', 'book', signal, async (source, target) => {
    assert.equal(source, 'stage'); assert.equal(target, 'book')
    const error = failures[calls++]
    if (error) throw error
  }, 'win32')
  assert.equal(calls, 4)
  for (const [platform, code] of [['linux', 'EBUSY'], ['win32', 'ENOENT']] as const) {
    calls = 0
    await assert.rejects(movePath('stage', 'book', signal, async () => { calls++; throw failure(code) }, platform), { code })
    assert.equal(calls, 1)
  }
  const controller = new AbortController()
  calls = 0
  await assert.rejects(movePath('stage', 'book', controller.signal, async () => {
    calls++; controller.abort(); throw first
  }, 'win32'), { name: 'AbortError' })
  assert.equal(calls, 1)
  calls = 0
  await assert.rejects(movePath('stage', 'book', signal, async () => {
    throw ++calls === 1 ? first : failure('EBUSY')
  }, 'win32'), error => error === first)
  assert.equal(calls, 7)
})

test('an atomic write replaces the file and leaves no temporary file behind, also when it fails', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'citer-atomic-'))
  try {
    const file = join(dir, 'record.json')
    await writeFile(file, 'old')
    await writeFileAtomic(file, 'new')
    assert.equal(await readFile(file, 'utf8'), 'new')
    await assert.rejects(writeFileAtomic(join(dir, 'missing', 'record.json'), 'x'), { code: 'ENOENT' })
    assert.deepEqual(await readdir(dir), ['record.json'])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
