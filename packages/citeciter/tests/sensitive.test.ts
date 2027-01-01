import assert from 'node:assert/strict'
import { test } from 'node:test'
import { secretAt, sensitive } from '../src/host/sensitive.ts'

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

test('a plain sentence after a credential word in a prose file is a description; real values and pathless calls stay strict', () => {
  const free = ['- Token: 视觉 token 数量控制在 256 以内', 'Password: see the lab wiki', 'API key: 不需要', 'The secret: nobody reads the appendix.',
    'password:\nsee the lab wiki', '- textbox "API 密钥":\n  - /placeholder: 输入 API 密钥']
  for (const text of free) {
    assert.equal(sensitive(text, 'survey/notes.md'), false, text)
    assert.equal(sensitive(text), true, `without a path: ${text}`)
    assert.equal(sensitive(text, 'config.yml'), true, `not prose: ${text}`)
  }
  for (const text of ['Password: hunter2 (change it later)', '密码：我的生日19980102', '密码：abc123，登录后改', 'token = "abc def"', 'api_key: sk_xyzabc',
    'passphrase: correct horse battery staple', '口令：芝麻开门', '助记词：apple banana cherry', 'password:\nhunter2', 'Password: secret',
    'token: `abc def`', 'Password: Hello World1', '---\npassword: see the lab wiki\n---\n', 'Intro\n\n```yaml\npassword: see the lab wiki\n```']) {
    assert.equal(sensitive(text, 'survey/notes.md'), true, text)
  }
  assert.equal(secretAt('# Setup\n\nUse the wiki.\nPassword: hunter2 (change it later)\n', 'a.md'), 23)
})

test('a typed secret in prose needs a sign of a sentence, because a password can be plain words', () => {
  for (const text of ['Password: see the lab wiki', 'credentials: none required', 'secret: ask Anna, she knows', 'pwd: stored elsewhere (vault)',
    '密码：见实验室文档', 'connection string: same as staging']) {
    assert.equal(sensitive(text, 'notes.md'), false, text)
  }
  for (const text of ['wifi password: correct horse battery staple\n', 'password: correct horse battery staple', 'passwd: purple monkey dishwasher',
    '密码：小猫 fish 2', '密码：小猫咪 hello', '密码：芝麻开门 1234', 'Secret: tango foxtrot']) {
    assert.equal(sensitive(text, 'notes.md'), true, text)
  }
  assert.notEqual(secretAt('password: correct horse battery staple\n'), undefined)
  assert.notEqual(secretAt('password: correct horse battery staple\n', 'notes.py'), undefined)
  assert.equal(sensitive('API key: not needed here', 'notes.md'), false)
  assert.equal(sensitive('Token: plain words only', 'notes.md'), false)
})
