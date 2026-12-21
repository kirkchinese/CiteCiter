/** The demo's sample lectures (also used by the golden tests). */
import type { BoardLectureArgs } from '../../src/protocol/types.ts'
import { pythagoras } from './pythagoras.ts'
import { projectile } from './projectile.ts'
import { binarySearch } from './binary-search.ts'
import { analects } from './analects.ts'
import { features } from './features.ts'

export const LECTURES: Readonly<Record<string, readonly BoardLectureArgs[]>> = {
  pythagoras,
  projectile,
  'binary-search': binarySearch,
  analects,
  features,
}
