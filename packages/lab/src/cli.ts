/**
 * `pnpm lab walk [--dsh <dsh.cmd>] [--only <step>[,<step>]] [--keep] [--dark] [--package <plugin.tgz>]`
 *
 * Uses Citer like a person in a throw-away DSH home with a scripted model, and writes a report with a picture per
 * step to `packages/lab/.artifacts/walk/<time>/index.html`. Exit code 1 when a step failed.
 */
import { DESKTOP_CLI } from './home.ts'
import { walk } from './walk.ts'

const [command = 'help', ...rest] = process.argv.slice(2)

/** The value after `--name`, if given. */
function option(name: string): string | undefined {
  const at = rest.indexOf(`--${name}`)
  return at < 0 ? undefined : rest[at + 1]
}

if (command === 'walk') {
  process.exitCode = await walk({
    root: process.env.CITER_LAB_DIR ?? 'E:\\dsh-citer-lab',
    cli: option('dsh') ?? process.env.CITER_LAB_DSH ?? DESKTOP_CLI,
    // PowerShell passes `a,b` as `a b`, so spaces separate steps too.
    only: (option('only') ?? '').split(/[\s,]+/u).filter(Boolean),
    keep: rest.includes('--keep'),
    dark: rest.includes('--dark'),
    plugin: option('package'),
  })
} else {
  console.log('usage: pnpm lab walk [--dsh <dsh.cmd>] [--only <step>[,<step>]] [--keep] [--dark] [--package <plugin.tgz>]')
  process.exitCode = command === 'help' ? 0 : 2
}
