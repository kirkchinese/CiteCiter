import assert from 'node:assert/strict'
import { readFileSync, globSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

// Remote methods run on the Cordis service proxy, where a `#` field throws "Cannot read private member". Unit tests
// cannot load these files (decorators), so the source itself is checked.
test('Remote classes hold no ECMAScript private members', () => {
  const host = join(import.meta.dirname, '..', 'src', 'host')
  const files = globSync('**/remote.ts', { cwd: host })
  assert.ok(files.length >= 7)
  for (const file of files) {
    const source = readFileSync(join(host, file), 'utf8')
    assert.match(source, /@Remote\(/u, file)
    assert.doesNotMatch(source, /\bthis\.#|^\s*(?:(?:readonly|static|async|get|set)\s+)*#[A-Za-z_]/mu, file)
  }
})
