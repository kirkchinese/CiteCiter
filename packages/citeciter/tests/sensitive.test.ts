import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sensitive } from '../src/host/sensitive.ts'

test('detect compound credential names across code, XML and configuration without parsing the file', () => {
  const value = 'ab12'.repeat(8)
  for (const name of ['AWS_SECRET_ACCESS_KEY', 'aws_secret_access_key', 'signing_key', 'encryption-key', 'sessionKey', 'accountKey',
    'myServiceKey', 'auth_key', 'webhookSecret', 'webhookSigningKey', 'client_secret', 'sharedKey', 'masterKey', 'jwtKey']) {
    for (const [path, text] of [['config.ini', `${name}=${value}`], ['config.yml', `${name}: ${value}`],
      ['settings.py', `${name} = "${value}"`], ['config.xml', `<${name}>${value}</${name}>`], ['settings.ts', `const ${name}: string = '${value}'`]] as const) {
      assert(sensitive(text, path), `${path}: ${name}`)
    }
  }
})

test('recognize provider-specific values even under an unrelated field name; a bare prefix is not enough', () => {
  const shapes = [['sk_live_', 24], ['rk_live_', 24], ['sk_test_', 24], ['AIza', 35], ['ya29.', 48], ['glpat-', 20],
    ['npm_', 36], ['hf_', 34], ['shpat_', 32], ['dop_v1_', 64], ['xapp-', 42], ['ASIA', 16]] as const
  for (const [prefix, length] of shapes) {
    assert(sensitive(`const value = "${prefix}${'A'.repeat(length)}"`, 'test.ts'), prefix)
    assert(!sensitive(`Prefix ${prefix} is reserved.`), prefix)
  }
  assert(sensitive(`SG.${'a'.repeat(22)}.${'b'.repeat(43)}`))
  assert(sensitive(`eyJ${'a'.repeat(12)}.${'b'.repeat(24)}.${'c'.repeat(43)}`))
  assert(sensitive(`Endpoint=local;AccountKey=${'a'.repeat(86)}==;`))
})

test('nonliteral declarations, references, JSX props and storage slot names are not secrets', () => {
  for (const text of ['type AccessKey = keyof typeof messages', 'interface Settings { signingKey: string\n accountKey: string }',
    'const signingKey = await loadKey()', 'const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY', 'const apiKey = config.apiKey',
    'const sessionKey = compute<string>(name)', 'const SESSION_ORDER_KEY = "__flat_session_order__"',
    'const account: Record<SessionLabelKey, string> = {}', '<SessionView key={row.id} />', 'const message = "the session key"']) {
    assert.equal(sensitive(text, 'fixture.tsx'), false, text)
  }
  assert.equal(sensitive('signingKey = await loadKey()'), false)
  assert.equal(sensitive('signingKey = process.env.KEY'), false)
})
