/**
 * Run Citer's type check and tests against other DSH versions: `pnpm test:compat [version|tag…]`.
 * Each version gets a private copy of the working tree outside the repository, its `@deepseek-ai/dsh*` dev packages at that
 * version and the Cordis and Schemastery that version asks for, a fresh install, `pnpm typecheck` and `pnpm test`.
 * The repository and its node_modules are never touched, so other work in the tree can go on.
 * Without arguments the version npm calls `latest` runs, the only one Citer maintains; a dist-tag is resolved on npm.
 * The copies live in $CITER_COMPAT_DIR, else in the system temp folder, and are kept for a look after a failure.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const root = process.env.CITER_COMPAT_DIR ?? join(tmpdir(), 'citer-compat')
const windows = process.platform === 'win32'
/** Names never copied: history, private work, installed modules, build output and lab artifacts. */
const SKIP = new Set(['.git', '.work', '.refs', 'node_modules', '.artifacts'])
const BUILT = join('packages', 'citeciter', 'lib')

/** Arguments here are plain words; Windows needs a shell for `npm.cmd` and `pnpm.cmd`, so they are joined into one line. */
function run(command, args, cwd) {
  const options = { cwd, encoding: 'utf8', maxBuffer: 1 << 28,
    env: { ...process.env, CI: '1', npm_config_verify_deps_before_run: 'false', pnpm_config_verify_deps_before_run: 'false' } }
  const r = windows ? spawnSync([command, ...args].join(' '), { ...options, shell: true }) : spawnSync(command, args, options)
  return { ok: r.status === 0, stdout: r.stdout ?? '', output: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}

function npmView(spec, field) {
  const r = run('npm', ['view', spec, field, '--json'], tmpdir())
  if (!r.ok) throw new Error(`npm view ${spec} ${field} failed:\n${r.output.slice(-800)}`)
  const text = r.stdout.trim()
  const value = text === '' ? undefined : JSON.parse(text)
  // Some npm versions wrap a single result in a list.
  return Array.isArray(value) ? value.at(-1) : value
}

/** A version stays; a dist-tag becomes the version it points to. */
function resolveVersion(spec) {
  if (/^\d+\.\d+\.\d+/u.test(spec)) return spec
  const version = npmView(`@deepseek-ai/dsh@${spec}`, 'version')
  if (typeof version !== 'string') throw new Error(`no DSH version for tag ${spec}`)
  return version
}

/** The Cordis and Schemastery ranges DSH itself depends on at that version. */
function companions(version) {
  const found = {}
  for (const name of ['@deepseek-ai/dsh', '@deepseek-ai/dsh-agent']) {
    for (const field of ['dependencies', 'peerDependencies']) {
      const deps = npmView(`${name}@${version}`, field) ?? {}
      for (const key of ['@deepseek-ai/cordis', '@deepseek-ai/schemastery']) found[key] ??= deps[key]
    }
  }
  return found
}

function copyTree(target) {
  fs.rmSync(target, { recursive: true, force: true })
  fs.cpSync(repo, target, {
    recursive: true,
    filter: source => {
      const rel = relative(repo, source)
      if (rel === '') return true
      if (rel === BUILT) return false
      return !rel.split(sep).some(part => SKIP.has(part))
    },
  })
  // The repository's lockfile stays: pnpm re-resolves only the changed DSH entries, so other packages keep their tested versions.
}

/** Point every dev dependency on DSH at the version, Cordis and Schemastery at its ranges; peers stay as published. */
function retarget(target, version, extra) {
  const manifests = ['package.json', ...fs.readdirSync(join(target, 'packages')).map(name => join('packages', name, 'package.json'))]
  for (const rel of manifests) {
    const file = join(target, rel)
    if (!fs.existsSync(file)) continue
    const json = JSON.parse(fs.readFileSync(file, 'utf8'))
    for (const field of ['dependencies', 'devDependencies']) {
      for (const name of Object.keys(json[field] ?? {})) {
        const range = json[field][name]
        if (range.startsWith('workspace:')) continue
        if (name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-')) json[field][name] = version
        else if (extra[name]) json[field][name] = extra[name]
      }
    }
    fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`)
  }
}

function count(output) {
  const pick = word => [...output.matchAll(new RegExp(`^\\S* ${word} (\\d+)$`, 'gmu'))].reduce((sum, m) => sum + Number(m[1]), 0)
  return { tests: pick('tests'), pass: pick('pass'), fail: pick('fail') }
}

const specs = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
const rows = []
for (const spec of specs.length > 0 ? specs : ['latest']) {
  const started = Date.now()
  const row = { dsh: spec, install: '-', typecheck: '-', tests: '-', seconds: 0 }
  rows.push(row)
  try {
    const version = resolveVersion(spec)
    row.dsh = version === spec ? version : `${version} (${spec})`
    const target = join(root, version)
    console.log(`\n== DSH ${row.dsh} in ${target}`)
    copyTree(target)
    retarget(target, version, companions(version))
    const install = run('pnpm', ['install', '--no-frozen-lockfile', '--prefer-offline', '--ignore-scripts'], target)
    row.install = install.ok ? 'ok' : 'FAILED'
    if (!install.ok) { console.log(install.output.slice(-2000)); continue }
    const check = run('pnpm', ['typecheck'], target)
    row.typecheck = check.ok ? 'ok' : 'FAILED'
    if (!check.ok) console.log(check.output.split('\n').filter(line => /error TS/u.test(line)).slice(0, 30).join('\n'))
    const test = run('pnpm', ['test'], target)
    const n = count(test.output)
    row.tests = `${n.pass}/${n.tests}${test.ok ? '' : ' FAILED'}`
    if (!test.ok) console.log(test.output.split('\n').filter(line => /^\s*(✖|not ok)/u.test(line)).slice(0, 30).join('\n'))
  } catch (error) {
    row.install = `error: ${String(error).split('\n')[0].slice(0, 120)}`
  } finally {
    row.seconds = Math.round((Date.now() - started) / 1000)
  }
}

console.log('\n| DSH | install | typecheck | tests passed | seconds |\n| --- | --- | --- | --- | --- |')
for (const r of rows) console.log(`| ${r.dsh} | ${r.install} | ${r.typecheck} | ${r.tests} | ${r.seconds} |`)
process.exitCode = rows.every(r => r.install === 'ok' && r.typecheck === 'ok' && !r.tests.includes('FAILED') && r.tests !== '-') ? 0 : 1
