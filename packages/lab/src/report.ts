/** The walk's report: one line per step with its picture, then what the page and DSH complained about. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Step } from './steps.ts'

/** The outcome of one step. */
export interface Row {
  readonly step: Step
  readonly result: 'pass' | 'fail' | 'skip'
  /** What was seen, in a plain sentence. */
  readonly seen: string
  /** Technical detail of a failure, for a developer. */
  readonly detail?: string
  readonly seconds: number
  readonly picture?: string
}

/** Everything the report shows. */
export interface Report {
  readonly rows: readonly Row[]
  readonly console: readonly string[]
  readonly warnings: readonly string[]
  readonly idle: readonly string[]
  /** The DSH version walked on. */
  readonly dsh: string
  readonly seconds: number
}

const MARK = { pass: '✓', fail: '✗', skip: '–' } as const

const escape = (text: string): string => text.replace(/[&<>"]/gu, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)

/**
 * Write `index.html` and `walk.txt` into the folder.
 * @param out - the run's folder, holding the pictures.
 * @param report - what to show.
 * @returns the text version, for the terminal.
 */
export function writeReport(out: string, report: Report): string {
  const count = (result: Row['result']): number => report.rows.filter(row => row.result === result).length
  const head = `${String(count('pass'))} 步正常，${String(count('fail'))} 步有问题，${String(count('skip'))} 步没走到 · 用了 ${report.seconds.toFixed(0)} 秒 · DSH ${report.dsh}`
  const sections: Array<[string, string, readonly string[]]> = [
    ['页面报的错', '断网和重启那两步里的连接错误是预料中的。', report.console],
    ['DSH 后台报的错', '', report.warnings],
    ['不动的 30 秒里的网络往来', '', report.idle],
  ]
  const text = [
    head,
    ...report.rows.map(row => `${MARK[row.result]} ${row.step.id.padEnd(9)} ${row.seconds.toFixed(1).padStart(5)} s  ${row.seen}${row.detail ? `  [${row.detail}]` : ''}`),
    '',
    ...sections.flatMap(([title, , lines]) => [`${title}：${String(lines.length)}`, ...lines.slice(0, 20).map(line => `  ${line}`)]),
  ].join('\n')
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>Citer 走一遍</title>
<style>
body { font: 15px/1.6 system-ui, sans-serif; margin: 24px; color: #222; max-width: 1400px; }
table { border-collapse: collapse; width: 100%; }
td, th { border-bottom: 1px solid #ddd; padding: 8px; text-align: left; vertical-align: top; }
th { font-weight: 600; color: #555; }
td.pass { color: #1a7f37; } td.fail { color: #cf222e; font-weight: 600; } td.skip { color: #888; }
small { display: block; color: #888; font-size: 12px; word-break: break-all; }
img { width: 320px; border: 1px solid #ccc; }
pre { white-space: pre-wrap; background: #f6f8fa; padding: 8px; font-size: 12px; }
</style></head><body>
<h1>Citer 走一遍</h1>
<p>${escape(head)}</p>
<table><tr><th></th><th>做什么</th><th>应该看到</th><th>看到了</th><th>秒</th><th>画面</th></tr>
${report.rows.map(row => `<tr><td class="${row.result}">${MARK[row.result]}</td><td>${escape(row.step.does)}</td><td>${escape(row.step.expect)}</td><td>${escape(row.seen)}${row.detail ? `<small>${escape(row.detail)}</small>` : ''}</td><td>${row.seconds.toFixed(1)}</td><td>${row.picture ? `<a href="${row.picture}"><img src="${row.picture}" alt=""></a>` : ''}</td></tr>`).join('\n')}
</table>
${sections.map(([title, note, lines]) => `<h2>${escape(title)}：${String(lines.length)}</h2>${note ? `<p>${escape(note)}</p>` : ''}${lines.length ? `<pre>${escape(lines.join('\n'))}</pre>` : '<p>没有。</p>'}`).join('\n')}
</body></html>
`
  writeFileSync(join(out, 'index.html'), html)
  writeFileSync(join(out, 'walk.txt'), `${text}\n`)
  return text
}
