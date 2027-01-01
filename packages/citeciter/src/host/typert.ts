/** Host Typert manifest, discovered by `dsh-typert-loader` through the package's `./typert` export. */
import type { TypertContribution } from '@deepseek-ai/dsh-typert-registry'
import { PACKAGE } from '../shared/protocol.ts'
import { DESCRIPTORS, SCHEMAS } from '../shared/typert.ts'

/** The strict Host contribution matching the `@Remote` methods of `CiteciterRemote`. */
export const TYPERT = {
  package: PACKAGE,
  face: 'host',
  schemas: Object.entries(SCHEMAS).map(([name, schema]) => ({ name, create: () => schema })),
  model: { services: [], events: [], objects: [] },
  invocations: DESCRIPTORS,
} satisfies TypertContribution

export default TYPERT
