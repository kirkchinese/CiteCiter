import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { listFolders } from '../src/host/paper/code.ts'

test('a folder offers a comparison only when it holds code: a program, a manifest or a repository', async t => {
  const root = await mkdtemp(join(tmpdir(), 'citer-folders-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const { signal } = new AbortController()
  const make = async (name: string, files: readonly string[], dirs: readonly string[] = []) => {
    const dir = join(root, name)
    for (const sub of ['', ...dirs]) await mkdir(join(dir, sub), { recursive: true })
    for (const file of files) await writeFile(join(dir, file), 'x')
    return listFolders(dir, signal)
  }
  assert.deepEqual(await make('reading', ['notes.md', 'paper.pdf', 'table.csv', 'data.json', 'plan.txt'], ['pictures']),
    { root: 'reading', folders: ['pictures'], code: false })
  assert.equal((await make('analysis', ['notes.md', 'model/fit.R'], ['model'])).code, true)
  assert.equal((await make('notebook', ['study.ipynb'])).code, true)
  assert.equal((await make('java', ['pom.xml'], ['src/main/java'])).code, true)
  assert.equal((await make('repository', ['README.md'], ['.git'])).code, true)
  assert.equal((await make('nested-git', ['README.md'], ['paper/.git'])).code, false)
  assert.deepEqual(await listFolders(undefined, signal), { root: null, folders: [], code: false })
})
