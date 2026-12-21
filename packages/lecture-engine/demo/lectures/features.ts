/** Feature check lecture (not in the demo menu): morph, erase sweep, camera zoom, move, focus and a geometry intersection. */
import type { BoardLectureArgs } from '../../src/protocol/types.ts'

export const features: readonly BoardLectureArgs[] = [{
  scene: { title: 'Features', layout: 'title-main-side' },
  beats: [
    { say: 'Expand the square.', do: [
      { op: 'write', el: { id: 'title', text: 'Features', in: 'title', size: 'l' } },
      { op: 'write', el: { id: 'e', math: '(a+b)^2', in: 'side', size: 'l' } },
      { op: 'morph', target: 'e', into: 'a^2+2ab+b^2' },
    ] },
    { say: 'Two circles meet at a point.', do: [
      { op: 'draw', el: { id: 'g', axes: { x: { range: [-3, 5] }, y: { range: [-3, 3] }, hidden: true, equal: true }, in: 'main' }, speed: 'instant' },
      { op: 'draw', el: { id: 'O', geo: { point: [0, 0] }, frame: 'g', label: 'O' } },
      { op: 'draw', el: { id: 'P', geo: { point: [2, 0] }, frame: 'g', label: 'P' }, with: true },
      { op: 'draw', el: { id: 'c1', geo: { circle: { center: 'O', r: 2 } }, frame: 'g' } },
      { op: 'draw', el: { id: 'c2', geo: { circle: { center: 'P', r: 2 } }, frame: 'g', color: 'blue' } },
      { op: 'draw', el: { id: 'X', geo: { intersect: ['c1', 'c2'], pick: 0 }, frame: 'g', label: 'X', color: 'yellow' } },
    ] },
    { say: 'Look closer.', do: [
      { op: 'camera', target: 'X', zoom: 2 },
      { op: 'camera', target: 'reset' },
    ] },
    { say: 'Move the formula and wipe the circles.', do: [
      { op: 'move', target: 'e', place: { cells: 'K6:O7' } },
      { op: 'erase', targets: ['c1', 'c2'] },
    ] },
  ],
}]
