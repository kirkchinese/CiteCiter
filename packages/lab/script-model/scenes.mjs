// Scenes for messages without an inline SCRIPT: (text, step, request) => blocks of this step, or undefined for "no next step".
const lecture = (title, lines) => ({ tool: 'board_lecture', ms: 400, args: { scene: { title }, beats: lines.map((say, i) => ({ say, do: [{ op: 'write', el: { text: `${title} · ${i + 1}`, ...(i ? { below: `t${i - 1}` } : {}), id: `t${i}` } }] })) } })
// open-reader: click runs on plos-social page 2 that last about 20 s, and reading on after a quote.
const plosNotes = [
  { lines: [4], quote: 'The University of Michigan Institutional Review Board', kind: 'method', title: '研究经过伦理审查', text: '密歇根大学的审查委员会批准了这项研究。', weight: 2 },
  { lines: [22], quote: 'Participants were text-messaged 5 times per day', kind: 'method', title: '每天发五次短信', text: '受试者两周里每天收到 5 次短信问卷。', weight: 1 },
  { lines: [9], quote: 'Not a sentence of this page', kind: 'result', title: '错的引文', text: '这条引文不在原文里。', weight: 3 },
]
const plosPairs = [
  { title: '每天五次、共十四天', text: '采样日程和论文一致。', verdict: 'same', lines: [22, 23], quote: 'Participants were text-messaged 5 times per day',
    code: [{ path: 'sim/wellbeing.py', from: 2, to: 4, marks: [{ line: 2, label: '每天 5 次' }] }] },
  { title: '伦理审查不在代码里', text: '不是代码：这是伦理审查的说明，本来就不会有实现。我在 sim/ 里搜过 review 和 consent。', verdict: 'missing', lines: [4], quote: 'The University of Michigan Institutional Review Board' },
]
const plosNotes3 = [
  { lines: [10], quote: 'satisfaction levels declined over time', kind: 'result', title: '满意度随时间下降', text: '两周里生活满意度在下降。', weight: 2 },
]
function openReader(text, step, request) {
  const marks = /请标出《plos-social》第 (\d+)(?:–(\d+))? 页|Mark what matters on pages? (\d+)(?:–(\d+))? of “plos-social”/u.exec(text)
  if (marks) {
    const first = Number(marks[1] ?? marks[3]), last = Number(marks[2] ?? marks[4] ?? first)
    const pages = Array.from({ length: last - first + 1 }, (_, i) => first + i)
    // One page read and one set of marks per page; the first wait keeps the run long enough to be seen running.
    const plan = pages.flatMap((page, i) => [[{ tool: 'paper_page', ms: 100, args: { page } }], [{ wait: i ? 1000 : 4000 }, { tool: 'paper_note', ms: 60, args: { page, notes: page === 2 ? plosNotes : page === 3 ? plosNotes3 : [] } }]])
    return [...plan, [{ text: `第 ${first}–${last} 页标好了。` }]][step]
  }
  if (/请把《plos-social》.*对照|Compare .* of “plos-social” with the implementation/u.test(text))
    return [[{ tool: 'read', ms: 300, args: { file_path: 'sim/wellbeing.py' } }], [{ wait: 3000 }, { tool: 'paper_code', ms: 150, args: { page: 2, pairs: plosPairs, remark: '这个文件夹只有采样日程的代码，论文的统计分析不在这里。' } }], [{ text: '第 2 页对照完了。' }]][step]
  if (/后面几页也讲讲/u.test(text)) {
    const doc = /doc="(D[0-9a-f]{8})"/u.exec((request.all ?? []).map(m => JSON.stringify(m.content ?? '')).join('\n'))?.[1] ?? 'plos-social.pdf'
    return [[{ tool: 'citer_read', args: { doc, target: { first: 3, last: 6 } } }], [{ text: `后面几页读到了（doc ${doc}）：$RESULT` }]][step]
  }
  return null
}
// page-stage: an answer about one page of the document beside the Topic, with the real links citer_find and citer_read return.
function pageStage(text, step, request) {
  const asked = /讲讲这一页|Explain this page|(?:接着讲|讲讲)第 (\d+) 页|(?:Go on with|Explain) page (\d+)/u.exec(text)
  if (!asked) return null
  const all = JSON.stringify(request.all ?? [])
  const doc = /doc=\\?"(D[0-9a-f]{8})/u.exec(all)?.[1] ?? 'plos-social.pdf'
  const page = Number(asked[1] ?? asked[2] ?? /at page (\d+) of/u.exec(all)?.[1] ?? 3)
  if (step === 0) return [{ tool: 'citer_find', args: { doc, query: 'Facebook' } }, { tool: 'citer_read', args: { doc, target: { first: page, last: page } } }]
  const links = [...new Set(JSON.stringify(request.results ?? []).match(/https:\/\/cite\.invalid\/C[0-9A-Za-z_-]+/gu) ?? [])]
  const at = i => links[i % Math.max(1, links.length)] ?? 'https://cite.invalid/C0'
  // The link named after the page comes from citer_read of that page (the last result), so it lands there.
  const own = JSON.stringify(request.results?.at(-1) ?? '').match(/https:\/\/cite\.invalid\/C[0-9A-Za-z_-]+/u)?.[0] ?? at(0)
  return [{ text: `第 ${page} 页讲的是脸书使用和情绪的关系（doc ${doc}）。\n\n1. 先给出个体内和个体间的相关。[第 ${page} 页](${own})\n2. 控制初始情绪后，使用脸书仍预测之后情绪变差。[原文](${at(1)})\n\n要接着讲第 ${page + 1} 页吗？（${links.length} 个链接）` }]
}
// page-stage: links that land on marked passages of page 3, for the lit place.
function litScene(text, step, request) {
  if (!/点亮测试/u.test(text)) return null
  const doc = /doc=\\?"(D[0-9a-f]{8})/u.exec(JSON.stringify(request.all ?? []))?.[1] ?? 'plos-social.pdf'
  if (step === 0) return [{ tool: 'citer_find', args: { doc, query: 'dashed diagonal line' } }, { tool: 'citer_find', args: { doc, query: 'satisfaction levels declined over time' } }]
  const links = [...new Set(JSON.stringify(request.results ?? []).match(/https:\/\/cite\.invalid\/C[0-9A-Za-z_-]+/gu) ?? [])]
  return [{ text: `表 1 的注释说明虚线上下的含义。[注释](${links[0]})\n\n生活满意度随时间下降。[结果](${links[1] ?? links[0]})` }]
}
// walk: a main conversation answer that edits a file, with two sentences to quote.
function editScene(text, step) {
  if (!/把每天的短信改成 6 次/u.test(text)) return null
  return [
    [{ tool: 'read', args: { file_path: 'sim/wellbeing.py' } }],
    [{ tool: 'edit', args: { file_path: 'sim/wellbeing.py', old_string: 'TEXTS_PER_DAY = 5', new_string: 'TEXTS_PER_DAY = 6' } }],
    [{ text: '第一句：每天发送的短信从五次改成了六次，采样更密。\n\n第二句：两周的天数没有改，总共还是十四天。' }],
  ][step]
}
// walk: the answer to a question asked on Citer's page says whether the model was told of a source conversation.
function aloneScene(text, step, request) {
  if (!/为什么天空是蓝的/u.test(text) || step !== 0) return null
  const source = (request.messages ?? []).find(m => m.source === 'citeciter-source')?.text ?? ''
  return [{ text: `收到：${text.slice(0, 60)}\n\n来源：${/stands alone|beside no conversation/u.test(source) ? '没有对话' : source ? '有对话' : '没有说明'}` }]
}
// walk: a Topic answer with two passages to quote.
function twoScene(text, step) {
  if (!/讲两句/u.test(text) || step !== 0) return null
  return [{ text: '甲段：采样从每天五次变成六次，同一个人一天里被问得更勤。\n\n乙段：天数不变，所以总的问卷数从七十份变成八十四份。' }]
}
// walk: a code lecture of the change in the main conversation, one overview and one change.
function changeScene(text, step) {
  if (!/讲讲这次改动|讲讲第 \d+ 轮改动|Explain these changes/u.test(text)) return null
  return [
    [{ tool: 'code_lecture', ms: 40, args: { part: { kind: 'overview', title: '短信次数', before: '每天 5 次', after: '每天 6 次' }, plan: ['次数'], beats: [{ code: 'h1', show: 'before', say: '先看改之前：每天五次。' }, { show: 'after', say: '改之后：每天六次。' }] } }],
    [{ tool: 'code_lecture', ms: 40, args: { part: { kind: 'change', title: '次数' }, beats: [{ code: 'h1', look: 'old2', state: 'old', say: '原来这一行是五。' }, { look: 'L2', state: 'diff', say: '现在是六。' }] } }],
    [{ text: '这次改动讲完了：$RESULT' }],
  ][step]
}
// walk: 上黑板讲, one lecture and a question; the answer names the passage and the document it came from, if any.
function teachScene(text, step, request) {
  if (!/用黑板把这段讲明白|Teach me this passage on the blackboard/u.test(text)) return null
  const doc = /doc=\\?"(D[0-9a-f]{8})/u.exec(JSON.stringify((request.all ?? []).slice(-6)))?.[1]
  return [[lecture('这一段', ['先看这一段说了什么。', '再看它为什么这样说。'])], [{ text: `这一段讲完了${doc ? `（doc ${doc}）` : ''}。考你一题：它说的是什么？` }]][step]
}
// walk: a main conversation too long to read in one tool result: about 60 000 Chinese characters of numbered
// sentences, then a turn with tool calls whose last sentence must still be readable.
function wholeScene(text, step) {
  if (/写一个很长的回答/u.test(text) && step === 0) return [{ ms: 0, chunk: 3000, text: Array.from({ length: 3600 }, (_v, n) => `第${n}句，说清楚这一步为什么要这样改。`).join('') }]
  if (/再看两个文件/u.test(text)) return [[{ text: '我先看两个文件。' }, { tool: 'glob', args: { pattern: '*.md' } }, { tool: 'glob', args: { pattern: '*.json' } }], [{ text: '看完了，结尾这句话要能读到。' }]][step]
  return null
}
export default (text, step, request) => {
  for (const scene of [editScene, aloneScene, twoScene, teachScene, changeScene, wholeScene]) {
    const blocks = scene(text, step, request ?? {})
    if (blocks !== null) return blocks
  }
  const lit = litScene(text, step, request ?? {})
  if (lit !== null) return lit
  const mine = openReader(text, step, request ?? {})
  if (mine !== null) return mine
  // lead: FIND <words> says which messages of the request hold these words, with the text around them.
  const find = /^FIND (.+)$/mu.exec(text)?.[1]
  if (find && step === 0) return [{ text: (request.all ?? []).flatMap(m => { const s = (m.content ?? []).map(b => b.text ?? '').join('\n'), i = s.indexOf(find); return i < 0 || s.includes('FIND ') ? [] : [`${m.source?.kind ?? m.role}: …${s.slice(Math.max(0, i - 120), i + 300)}…`] }).join('\n\n') || `nowhere: ${find}` }]
  const stage = pageStage(text, step, request ?? {})
  if (stage !== null) return stage
  if (/讲第一课/u.test(text)) return step === 0 ? [lecture('第一课', ['我们先看第一点，它是后面的基础。', '再看第二点，它把第一点用起来。', '最后把两点合在一起，做一个小结。'])] : [{ text: '第一课讲完了。' }]
  if (/讲第二课/u.test(text)) return step === 0 ? [lecture('第二课', ['现在讲新的内容，和上一课不同。', '这一点承接上一课的结论。', '第二课到此为止。'])] : [{ text: '第二课讲完了。' }]
  if (/^Agent .*(finished|sent)/su.test(text)) return step === 0 ? [{ text: `子代理有消息：${text.slice(0, 400)}` }] : undefined
  // The start and the end of a long message, so a question typed after a quote still shows in the answer.
  return step === 0 ? [{ text: `收到：${text.length > 240 ? `${text.slice(0, 120)}…${text.slice(-100)}` : text}` }] : undefined
}
