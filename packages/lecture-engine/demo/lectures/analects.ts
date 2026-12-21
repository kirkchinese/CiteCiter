/** Sample lecture (Chinese): a classical sentence from the Analects, word by word, then a modern rendering. */
import type { BoardLectureArgs } from '../../src/protocol/types.ts'

export const analects: readonly BoardLectureArgs[] = [{
  scene: { title: '学而时习之', layout: 'title-main' },
  beats: [
    {
      say: '这是《论语》的第一句。',
      chapter: '原文',
      do: [
        { op: 'write', el: { id: 'title', text: '《论语·学而》', in: 'title', size: 'l', color: 'yellow' } },
        { op: 'write', el: { id: 's', text: '学而时习之，不亦说乎？', cells: 'C3:N4', size: 'xl', align: 'center' } },
      ],
    },
    {
      say: '"时"不是"时常"，[[1]]而是"按时、在适当的时候"。',
      chapter: '字词',
      do: [
        { op: 'mark', target: { el: 's', text: '时' }, as: 'circle', color: 'yellow' },
        { op: 'write', el: { id: 'n1', text: '时：按时', near: { el: 's', text: '时' }, dir: 'n', color: 'yellow', size: 's' }, at: 1 },
      ],
    },
    {
      say: '"习"是温习、实践。',
      do: [
        { op: 'mark', target: { el: 's', text: '习' }, as: 'underline', color: 'green' },
        { op: 'write', el: { id: 'n2', text: '习：温习、实践', near: { el: 's', text: '习' }, dir: 's', color: 'green', size: 's' }, with: true },
      ],
    },
    {
      say: '最关键的是这个"说"，[[1]]它通"喜悦"的"悦"。',
      do: [
        { op: 'mark', target: { el: 's', text: '说' }, as: 'box', color: 'pink' },
        { op: 'write', el: { id: 'n3', text: '说 = 悦', near: { el: 's', text: '说' }, dir: 'n', color: 'pink', size: 'm' }, at: 1 },
      ],
      then: { check: { ask: '"不亦说乎"的"说"应该怎么读？', choices: ['shuō', 'yuè', 'shuì'], answer: 1, explain: '"说"通"悦"，读 yuè，意思是高兴。' } },
    },
    {
      say: '连起来就是：[[1]]学了之后按时温习，不也是很快乐的吗？',
      chapter: '译文',
      do: [
        { op: 'write', el: { id: 't', text: '学了之后按时温习，不也是很快乐的吗？', cells: 'C7:N8', size: 'l', align: 'center' }, at: 1 },
        { op: 'arrow', from: 's', to: 't', bend: 0 , with: true },
      ],
    },
    {
      say: '记住三个字：[[1]]时、习、说。',
      chapter: '小结',
      do: [
        { op: 'focus', targets: ['s', 'n1', 'n2', 'n3'] },
        { op: 'point', target: { el: 's', text: '说' }, at: 1, tap: true },
      ],
    },
  ],
}]
