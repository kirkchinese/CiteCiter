/**
 * Lab command line: `pnpm lab <command>`.
 *   install [--build] [--remove <pkg>]...  pack the plugin and install it into the lab profile (host stopped)
 *   start | stop | status | url            control the lab host on port 56420
 *   smoke [--idle <ms>]                    prove the skeleton loads: home tab, Topic stream, zero idle traffic
 *   topics [--idle <ms>]                   Topic runtime round trip with a real model (create, send, restart, delete)
 *   board [--count <n>] [--only <name>] [--voice]  a real model teaches up to three lectures on the board
 *   permission                             read-only → workspace-write switch: write tools appear, DSH approvals apply
 *   perf [--idle <ms>]                     first render, idle CPU/memory and one streaming turn, large vs empty Topic
 *   snapshot <label>                       hash every file of the host sessions and Citer roots
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { artifactsDir, citerRoot, hostSessions, LAB_PORT, labHome } from './env.ts'
import { snapshotFiles } from './files.ts'
import { labProcesses, labUrl, portOwners, startLab, stopLab } from './host.ts'
import { installPlugin } from './install.ts'
import { smoke } from './scenarios/smoke.ts'
import { boardScenario, voiceScenario } from './scenarios/board.ts'
import { copyLargestMigrated, perfScenario } from './scenarios/perf.ts'
import { permissionScenario } from './scenarios/permission.ts'
import { topicsScenario } from './scenarios/topics.ts'

const [command = 'help', ...rest] = process.argv.slice(2)

/** Values of a repeatable `--name value` option. */
function option(name: string): string[] {
  const values: string[] = []
  rest.forEach((value, index) => {
    const next = rest[index + 1]
    if (value === `--${name}` && next !== undefined) values.push(next)
  })
  return values
}

async function main(): Promise<number> {
  switch (command) {
    case 'install': {
      const result = await installPlugin({ build: rest.includes('--build'), remove: option('remove') })
      console.log(JSON.stringify(result, null, 2))
      return 0
    }
    case 'start':
      console.log(await startLab())
      return 0
    case 'stop':
      console.log(`stopped ${JSON.stringify(await stopLab())}; port ${String(LAB_PORT)} free`)
      return 0
    case 'status':
      console.log(JSON.stringify({ home: labHome, processes: labProcesses(), portOwners: portOwners(), url: await labUrl() }, null, 2))
      return 0
    case 'url':
      console.log((await labUrl()) ?? '')
      return 0
    case 'smoke': {
      const report = await smoke({ idleMs: Number(option('idle')[0] ?? 30_000) })
      console.log(JSON.stringify(report, null, 2))
      return report.passed ? 0 : 1
    }
    case 'topics': {
      const report = await topicsScenario({ idleMs: Number(option('idle')[0] ?? 60_000) })
      console.log(JSON.stringify(report, null, 2))
      return report.passed ? 0 : 1
    }
    case 'board': {
      const only = option('only')[0]
      const report = await boardScenario({ count: Number(option('count')[0] ?? 3), ...(only === undefined ? {} : { only }), voice: rest.includes('--voice') })
      console.log(JSON.stringify(report, null, 2))
      return report.passed ? 0 : 1
    }
    case 'voice': {
      const report = await voiceScenario({ topicId: option('topic')[0] ?? '', seconds: Number(option('seconds')[0] ?? 40) })
      console.log(JSON.stringify(report, null, 2))
      return report['failure'] === undefined ? 0 : 1
    }
    case 'permission': {
      const report = await permissionScenario()
      console.log(JSON.stringify(report, null, 2))
      return report.passed ? 0 : 1
    }
    case 'perf': {
      // `--copy-largest` measures a lab-owned copy of the largest migrated Topic under the lab conversation; the copy
      // is written while the host is stopped (the catalog is read once per start) and deleted by the scenario.
      let topicId: string | undefined
      if (rest.includes('--copy-largest')) {
        await stopLab()
        const copy = await copyLargestMigrated()
        console.log(`perf copy ${copy.topicId}: ${String(copy.logBytes)} bytes, ${String(copy.events)} events`)
        topicId = copy.topicId
        await startLab()
      }
      const report = await perfScenario({ idleMs: Number(option('idle')[0] ?? 60_000), topicId })
      console.log(JSON.stringify(report, null, 2))
      return report.passed ? 0 : 1
    }
    case 'snapshot': {
      const label = rest[0] ?? 'snapshot'
      const states = await snapshotFiles([hostSessions, citerRoot])
      const directory = join(artifactsDir, 'snapshots')
      await mkdir(directory, { recursive: true })
      const file = join(directory, `${label}-${new Date().toISOString().replace(/[:.]/gu, '-')}.json`)
      await writeFile(file, `${JSON.stringify(Object.fromEntries(states), null, 2)}\n`)
      console.log(`${String(states.size)} files -> ${file}`)
      return 0
    }
    default:
      console.log('usage: pnpm lab <install [--build] [--remove <pkg>] | start | stop | status | url | smoke [--idle <ms>] | topics [--idle <ms>] | board [--count <n>] | permission | perf [--idle <ms>] [--copy-largest] | snapshot <label>>')
      return command === 'help' ? 0 : 2
  }
}

process.exitCode = await main()
