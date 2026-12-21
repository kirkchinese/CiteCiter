/** Sample lecture (physics): horizontal projectile motion with axes, a parameterized plot and a traced ball. */
import type { BoardLectureArgs } from '../../src/protocol/types.ts'

export const projectile: readonly BoardLectureArgs[] = [{
  scene: { title: '平抛运动', layout: 'title-main-side', params: { v: 10 } },
  beats: [
    {
      say: '把小球从高处水平抛出，[[1]]它会沿一条曲线落下。',
      chapter: '现象',
      do: [
        { op: 'write', el: { id: 'title', text: '平抛运动', in: 'title', size: 'l', color: 'yellow' } },
        { op: 'draw', el: { id: 'ax', axes: { x: { range: [0, 30], step: 5, label: 'x / m' }, y: { range: [0, 20], step: 5, label: 'y / m' }, grid: true }, in: 'main' }, at: 1 },
      ],
    },
    {
      say: '从二十米高、以每秒十米的速度抛出，[[1]]轨迹是这样一条抛物线。',
      do: [
        { op: 'draw', el: { id: 'ball', shape: 'dot', points: [[0, 20]], frame: 'ax', r: 12, color: 'orange' } },
        { op: 'draw', el: { id: 'path', plot: '20 - 4.9*(x/v)^2', frame: 'ax', domain: [0, 30], color: 'blue', label: '轨迹' }, at: 1 },
        { op: 'trace', target: 'ball', along: 'path', with: true },
      ],
    },
    {
      say: '把运动拆成两个方向：[[1]]水平方向做匀速运动，[[2]]竖直方向做自由落体。',
      chapter: '分解',
      do: [
        { op: 'write', el: { id: 'h1', text: '**水平** 匀速', in: 'side' }, at: 1 },
        { op: 'write', el: { id: 'fx', math: 'x = v_0 t', in: 'side', color: 'blue' }, with: true },
        { op: 'write', el: { id: 'h2', text: '**竖直** 自由落体', in: 'side' }, at: 2 },
        { op: 'write', el: { id: 'fy', math: 'h = \\tfrac{1}{2} g t^2', in: 'side', color: 'green' }, with: true },
      ],
    },
    {
      say: '落地时间只由高度决定：[[1]]二十米高，大约两秒落地。',
      do: [
        { op: 'write', el: { id: 'ft', math: 't = \\sqrt{2h/g} \\approx 2.0\\,\\mathrm{s}', in: 'side' } },
        { op: 'mark', target: 'ft', as: 'box', color: 'yellow', at: 1 },
        { op: 'point', target: { el: 'ax', xy: [20, 0] }, with: true, tap: true },
      ],
    },
    {
      say: '如果把速度加到每秒十五米，[[1]]小球会飞得更远，但仍然两秒落地。',
      chapter: '变化',
      do: [
        { op: 'set', param: 'v', value: 15, at: 1 },
        { op: 'point', target: { el: 'ax', xy: [30, 0] }, with: true },
      ],
      then: { check: { ask: '速度加倍，落地时间会怎样？', choices: ['也加倍', '不变', '减半'], answer: 1, explain: '落地时间只由高度决定：t = √(2h/g)。' } },
    },
    {
      say: '小结：水平匀速、竖直自由落体，[[1]]两个方向互不影响。',
      chapter: '小结',
      do: [
        { op: 'write', el: { id: 'sum', text: '水平、竖直 **互不影响**', below: 'ft', gap: 40, color: 'yellow' }, at: 1 },
      ],
    },
  ],
}]
