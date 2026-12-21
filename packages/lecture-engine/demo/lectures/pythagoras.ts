/** Sample lecture (math): the Pythagorean theorem with an engine-solved construction. */
import type { BoardLectureArgs } from '../../src/protocol/types.ts'

export const pythagoras: readonly BoardLectureArgs[] = [{
  scene: { title: '勾股定理', layout: 'title-main-side' },
  beats: [
    {
      say: '今天我们认识勾股定理。',
      chapter: '引入',
      do: [{ op: 'write', el: { id: 'title', text: '勾股定理', in: 'title', size: 'l', color: 'yellow' } }],
    },
    {
      say: '先画一个直角三角形，[[1]]直角在 C 点。',
      do: [
        { op: 'draw', el: { id: 'g', axes: { x: { range: [-1, 5] }, y: { range: [-1, 4] }, hidden: true, equal: true }, in: 'main' }, speed: 'instant' },
        { op: 'draw', el: { id: 'C', geo: { point: [0, 0] }, frame: 'g', label: 'C' } },
        { op: 'draw', el: { id: 'A', geo: { point: [4, 0] }, frame: 'g', label: 'A' }, with: true },
        { op: 'draw', el: { id: 'B', geo: { point: [0, 3] }, frame: 'g', label: 'B' }, with: true },
        { op: 'draw', el: { id: 'tri', geo: { polygon: ['A', 'B', 'C'] }, frame: 'g' } },
        { op: 'draw', el: { id: 'rC', geo: { angle: ['A', 'C', 'B'], right: true }, frame: 'g' }, at: 1 },
      ],
    },
    {
      say: '两条直角边记作 a 和 b，[[1]]最长的这条边叫斜边，记作 c。',
      do: [
        { op: 'write', el: { id: 'la', text: 'a', near: 'tri#BC', size: 'l' } },
        { op: 'write', el: { id: 'lb', text: 'b', near: 'tri#CA', size: 'l' } },
        { op: 'mark', target: 'tri#AB', as: 'highlight', color: 'yellow', at: 1 },
        { op: 'write', el: { id: 'lc', text: 'c', near: 'tri#AB', color: 'yellow', size: 'l' }, with: true },
      ],
    },
    {
      say: '勾股定理说：[[1]]两条直角边的平方和，[[2]]等于斜边的平方。',
      chapter: '定理',
      do: [
        { op: 'write', el: { id: 'eq', math: '\\part{ab}{a^2+b^2}=\\part{c}{c^2}', in: 'side', size: 'l' }, at: 1 },
        { op: 'point', target: 'eq#ab', with: true },
        { op: 'point', target: 'eq#c', at: 2 },
        { op: 'mark', target: 'eq#c', as: 'circle', with: true },
      ],
    },
    {
      say: '验证一下：三的平方加四的平方是二十五，[[1]]正好是五的平方。',
      do: [
        { op: 'write', el: { id: 'chk', math: '3^2+4^2=9+16=25', in: 'side' } },
        { op: 'write', el: { id: 'chk2', math: '25=5^2', in: 'side', color: 'green' }, at: 1 },
        { op: 'mark', target: 'chk2', as: 'check', with: true },
      ],
      then: { check: { ask: '两条直角边是 6 和 8，斜边是多少？', choices: ['10', '12', '14'], answer: 0, explain: '6²+8²=36+64=100=10²' } },
    },
    {
      say: '记住这个图：[[1]]直角对着的就是斜边，它总是最长的。',
      chapter: '小结',
      do: [
        { op: 'focus', targets: ['tri', 'lc', 'eq'] },
        { op: 'write', el: { id: 'sum', list: ['直角边 a、b', '斜边 c 最长', '$a^2+b^2=c^2$'], in: 'side', size: 'm' }, at: 1 },
        { op: 'focus', targets: 'off' },
      ],
    },
  ],
}]
