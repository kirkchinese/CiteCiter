/** Shape of the Remote method lists that `typert.ts` aggregates; feature lists check against it with `satisfies`. */

/** One Remote method: unary calls resolve once, streams yield frames until cancelled. */
export interface MethodSpec {
  readonly mode: 'unary' | 'stream'
  /** Name of the input schema in the aggregated `SCHEMAS`. */
  readonly input: string
  /** Name of the result schema, or of each frame for a stream. */
  readonly result: string
  /** The unary result is one raw `Uint8Array`, carried as a Typert byte attachment instead of JSON. */
  readonly bytes?: true
}
