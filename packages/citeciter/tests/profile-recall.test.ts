import assert from 'node:assert/strict'
import test from 'node:test'
import { BM25, tokenize } from '../src/host/profile/bm25.ts'
import { RecallIndex } from '../src/host/profile/recall.ts'

const subjects = {
  '梯度下降': ['以为梯度指向下降最快的方向', '学习率太大会越过最低点', '混淆损失和准确率', '动量像滚动的小球', '会做链式求导', '没理解批量大小的影响', '会画等高线'],
  '概率论': ['把独立误认为互斥', '条件概率会改变样本空间', '贝叶斯公式分母的意义不清楚', '能算二项分布的期望', '不懂方差相加的条件', '频率不等于概率', '会用树状图'],
  '天文学': ['恒星视差和距离成反比', '把红移当成星体颜色', '能解释日食和月食', '不懂潮汐锁定', '黑洞的事件视界', '开普勒第三定律', '喜欢用地球轨道作单位'],
  '线性代数': ['矩阵乘法的顺序很重要', '特征向量方向保持不变', '秩与零空间的关系', '行列式表示体积缩放', '正交投影的几何意义', '理解向量加法', '不会用高斯消元'],
  '操作系统': ['不懂虚拟内存如何分页', '知道互斥锁与死锁的区别', '线程共享进程地址空间', '上下文切换的开销', '文件描述符和句柄混淆', '会画调度时间线', '理解缺页中断'],
  '经济学': ['不知道机会成本如何计算', '供需曲线交点', '通胀与购买力', '边际效用递减', '分不清利率和汇率', '知道外部性', '偏好生活中的例子'],
  'React': ['Confuses effects with event handlers', 'Closures capture stale state', 'Hooks cannot run inside loops', 'Unclear why lists need stable keys', 'Understands context providers', 'Memoization is not correctness', 'Prefers components without classes'],
  'Databases': ['Transactions can roll back', 'Does not understand phantom reads', 'Confuses indexes and constraints', 'Knows inner joins', 'Uncertain about normalization', 'Mistakes null for zero', 'Can write recursive queries'],
  'Classical mechanics': ['Momentum is conserved in collisions', 'Mixes up torque and force', 'Can draw free body diagrams', 'Does not follow angular acceleration', 'Distinguishes mass from weight', 'Understands Hooke’s law'],
  'Networking': ['TCP retransmits lost packets', 'DNS resolves domain names', 'Confuses routers and switches', 'Unclear why subnets need masks', 'Can read HTTP status codes', 'Prefers diagrams of the handshake'],
  'Botany': ['Understands photosynthesis in chloroplasts', 'Unsure why stomata close', 'Roots absorb minerals', 'Identifies seed dispersal mechanisms', 'Confuses xylem with phloem', 'Understands the role of pollen'],
  'Music theory': ['Major and minor thirds sound different', 'Can identify a perfect fifth', 'Does not know how inversions work', 'Confuses tempo and meter', 'Understands relative keys', 'Prefers examples on piano'],
}
export const corpus = Object.entries(subjects).flatMap(([title, points]) => points.map(text => ({ title, text })))
export function indexOf(size: number) {
  const index = new RecallIndex()
  const files = new Map<string, string>()
  for (let i = 0; i < size; i++) {
    const { title, text } = corpus[i % corpus.length]!
    const id = i.toString(16).padStart(8, '0')
    const file = `${title}${Math.floor(i / corpus.length)}`
    files.set(file, `${files.get(file) ?? ''}- [${id}] unsure: ${text} (2026-12-24, stated)\n`)
  }
  for (const [name, body] of files) index.replace(name, name.replace(/\d+$/u, ''), body)
  return index
}

const cases: [query: string, expected: string][] = [
  ['为什么要减掉梯度？', '梯度指向'], ['再说说梯度下降里的学习率', '学习率'], ['准确率高了就够了吗', '准确率'],
  ['独立和互斥是一回事吗', '独立'], ['贝叶斯公式怎么用', '贝叶斯'], ['扔骰子，怎么算条件概率？', '条件概率'],
  ['恒星距离和视差有什么关系', '视差'], ['什么叫潮汐锁定？', '潮汐'], ['矩阵乘法能交换吗', '矩阵乘法'],
  ['怎么求特征向量', '特征向量'], ['用图讲讲正交投影', '正交投影'], ['进程和线程有什么区别？', '线程'],
  ['> 虚拟内存\n\n这个能举个例子吗', '虚拟内存'], ['机会成本可以为零吗？', '机会成本'], ['为什么边际效用会变小？', '边际效用'],
  ['Can a React hook go inside a loop?', 'Hooks'], ['Why is this closure stale?', 'Closures'], ['Explain stable keys in React', 'stable keys'],
  ['What is a phantom read?', 'phantom'], ['How does an inner join work?', 'joins'], ['When should I use an index?', 'indexes'],
  ['Is momentum always conserved?', 'Momentum'], ['What makes torque different?', 'torque'], ['Could you draw a free body diagram?', 'diagrams'],
  ['Who retransmits a TCP packet?', 'TCP'], ['How is a domain name resolved?', 'DNS'], ['Explain the subnet mask', 'subnets'],
  ['Where does photosynthesis happen?', 'photosynthesis'], ['Compare xylem and phloem', 'xylem'], ['What is a chord inversion?', 'inversions'],
]
const negatives = ['帮我看看这个报错', '还没有理解，可以举个例子吗？', '讲一下烘焙面包', '今天上海天气怎么样？', '怎么计算快递运费？',
  'Can you explain this again please?', 'What should I cook tonight?', 'How do I change the font size?', 'Can you help me write a birthday card?', 'Tell me about the history of Rome.']

test('bilingual retrieval on 12 subjects, 80 points and 40 requests; warm selection on 500 points', t => {
  assert.equal(corpus.length, 80)
  const index = indexOf(80)
  const misses = cases.filter(([query, expected]) => !index.select(query)?.points.slice(0, 3).some(p => corpus[parseInt(p.id, 16)]!.text.includes(expected)))
  const noise = negatives.filter(q => index.select(q))
  t.diagnostic(JSON.stringify({ hits: 30 - misses.length, silent: 10 - noise.length, misses, noise }))
  const large = indexOf(500)
  const times = Array.from({ length: 600 }, (_, i) => {
    const start = performance.now()
    large.select(cases[i % cases.length]![0])
    return performance.now() - start
  }).sort((a, b) => a - b)
  t.diagnostic(`500 points (ms): median ${times[300]!.toFixed(3)}, p95 ${times[570]!.toFixed(3)}`)
  assert.ok(misses.length <= 3 && noise.length <= 1)
})

test('clip both ends, normalize mixed scripts and inflections, reject common words even for tiny profiles', () => {
  assert.ok(tokenize('使用ReactHooks时').includes('hook'))
  assert.ok(tokenize('C++ .Net C#').includes('cpp'))
  const index = indexOf(5)
  assert.equal(index.select('这个是什么？可以解释一下吗？'), undefined)
  assert.match(index.select(`x${'z'.repeat(5000)}学习率`)!.text, /学习率/u)
  const bm = new BM25<string>()
  bm.add('1', 'Moon', 'tides', 'foo')
  bm.add('1', 'Sun', 'light', 'bar')
  assert.deepEqual(bm.rank('moon'), [])
  assert.deepEqual(bm.rank('sun'), ['bar'])
})

test('recall respects character, subject and point limits, and names a subject it left out', () => {
  const index = new RecallIndex()
  for (let i = 0; i < 12; i++) index.replace(`file${i}`, '概率', `- [12345678] knows: 概率${'学'.repeat(230)}\n`)
  const hit = index.select('概率')!
  // Counted in characters: three Chinese lines of 250 characters fit, where 2048 bytes held two.
  const [notes, more] = hit.text.split('\nMore points match: ')
  assert.ok(notes!.length <= 2048 && hit.points.length === 3)
  assert.equal(more, 'citer_profile({"action":"read","subject":"概率"}).')
  for (let i = 0; i < 12; i++) index.replace(`file${i}`, '概率', `- [12345678] knows: 概率\n`)
  assert.equal(index.select('概率')!.points.length, 3)
  assert.equal(indexOf(80).select('React 梯度下降 操作系统')!.points.length, 8)
})
