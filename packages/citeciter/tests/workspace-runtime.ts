/** Test-only adapter: run actual Git with the same argv, stdio, environment removals and cancellation as the Host seam. */
import { spawn, spawnSync } from 'node:child_process'
import type { SubprocessRuntime, SubprocessSpawnSpec } from '@deepseek-ai/dsh-subprocess'

export function git(cwd: string, ...args: string[]): string {
  const result = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args], {
    cwd, windowsHide: true, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null' },
  })
  if (result.status !== 0) throw new Error(result.stderr || String(result.error))
  return result.stdout.trim()
}

export function gitRuntime(onSpawn?: (spec: SubprocessSpawnSpec) => void): SubprocessRuntime {
  return {
    resolveExecutable: async () => 'git',
    spawn(spec: SubprocessSpawnSpec) {
      onSpawn?.(spec)
      const child = spawn('git', spec.argv.slice(1), { cwd: spec.cwd, stdio: 'pipe', windowsHide: true,
        signal: spec.signal, env: { ...process.env, ...spec.env } })
      let stderr = ''
      child.stderr.on('data', data => { stderr += String(data) })
      const done = new Promise<{ exitCode: number | null }>((resolve, reject) => {
        child.on('error', reject)
        child.on('close', exitCode => resolve({ exitCode }))
      })
      child.stdin.end(typeof spec.stdio.stdin === 'object' ? spec.stdio.stdin.data : '')
      return { done, stdout: child.stdout, collected: { stderr: { readFrom: () => ({ text: stderr }) } } }
    },
  } as unknown as SubprocessRuntime
}
