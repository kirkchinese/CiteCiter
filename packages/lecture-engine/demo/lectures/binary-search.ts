/** Sample lecture (programming): a binary-search walkthrough with line marks and a trace table. */
import type { BoardLectureArgs } from '../../src/protocol/types.ts'

const code = [
  'def search(a, target):',
  '    lo, hi = 0, len(a) - 1',
  '    while lo <= hi:',
  '        mid = (lo + hi) // 2',
  '        if a[mid] == target:',
  '            return mid',
  '        if a[mid] < target:',
  '            lo = mid + 1',
  '        else:',
  '            hi = mid - 1',
  '    return -1',
].join('\n')

export const binarySearch: readonly BoardLectureArgs[] = [{
  scene: { title: 'Binary search', layout: 'title-2col' },
  beats: [
    {
      say: 'Binary search finds a value in a sorted list by halving the range each step.',
      chapter: 'Idea',
      do: [
        { op: 'write', el: { id: 'title', text: 'Binary search', in: 'title', size: 'l', color: 'yellow' } },
        { op: 'write', el: { id: 'code', code, lang: 'python', in: 'left', size: 26 }, speed: 'fast' },
      ],
    },
    {
      say: 'We keep two indexes, [[1]]lo and hi, that bound the part still in play.',
      do: [
        { op: 'mark', target: 'code#L2', as: 'box', at: 1 },
        { op: 'write', el: { id: 'arr', text: 'a = [2, 5, 8, 12, 16, 23, 38]', in: 'right', font: 'mono', size: 's' } },
        { op: 'write', el: { id: 'goal', text: 'target = **23**', in: 'right', size: 's', color: 'green' }, with: true },
      ],
    },
    {
      say: 'Each round looks at the middle element.',
      chapter: 'Loop',
      do: [
        { op: 'point', target: 'code#L4', tap: true },
        { op: 'mark', target: 'code#L4', as: 'underline', with: true },
        { op: 'write', el: { id: 'trace', table: [['lo', 'hi', 'mid', 'a[mid]'], ['0', '6', '3', '12']], header: true, in: 'right', size: 's' } },
      ],
    },
    {
      say: 'Twelve is smaller than twenty-three, [[1]]so the answer must be on the right: lo moves past mid.',
      do: [
        { op: 'mark', target: 'code#L7-L8', as: 'box', color: 'blue', at: 1 },
        { op: 'erase', targets: ['trace'] },
        { op: 'write', el: { id: 'trace2', table: [['lo', 'hi', 'mid', 'a[mid]'], ['0', '6', '3', '12'], ['4', '6', '5', '23']], header: true, in: 'right', size: 's' } },
      ],
    },
    {
      say: 'Now the middle element is twenty-three. [[1]]Found it: return index five.',
      do: [
        { op: 'mark', target: 'trace2#r3', as: 'highlight', color: 'green' },
        { op: 'mark', target: 'code#L5-L6', as: 'box', color: 'green', at: 1 },
        { op: 'point', target: 'code#L6', with: true, tap: true },
      ],
      then: { check: { ask: 'At most how many rounds does binary search need for 1000 sorted items?', choices: ['About 10', 'About 100', 'About 500'], answer: 0, explain: 'Each round halves the range, and 2^10 = 1024.' } },
    },
    {
      say: 'Halving each round means about log two of n rounds.',
      chapter: 'Recap',
      do: [
        { op: 'write', el: { id: 'cost', math: 'O(\\log_2 n)', in: 'right', size: 'l', color: 'yellow' } },
        { op: 'mark', target: 'cost', as: 'circle', color: 'yellow' },
      ],
    },
  ],
}]
