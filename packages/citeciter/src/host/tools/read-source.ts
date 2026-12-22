/** The `read_source_session` tool: bounded, seq-addressed reads of the Topic's own source conversation only. */
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { SourceLog } from '../evidence.ts'
import { readSource } from '../source-reader.ts'

/** Tool name. */
export const READ_SOURCE_TOOL = 'read_source_session'

/** A source log opened for one call; `release` frees what the opening retained. */
export interface OpenedSource {
  readonly log: SourceLog
  readonly release: () => void
}

/**
 * Define the tool for one Topic.
 * @param open - opens the Topic's source conversation; never another one.
 * @returns the tool definition to register on the Topic agent.
 */
export function readSourceTool(open: (signal: AbortSignal) => Promise<OpenedSource>) {
  return defineTool({
    name: READ_SOURCE_TOOL,
    description: 'Read the source conversation of this Topic as Markdown with one heading per event seq (at most 24 KiB per call). '
      + 'Give fromSeq/throughSeq for a range, aroundSeq or aroundText for a window around one message, or nothing for the newest messages. '
      + 'The answer names the seq to continue from when more exists.',
    host: 'independent',
    parameters: {
      fromSeq: { type: 'integer', description: 'First seq to read.' },
      throughSeq: { type: 'integer', description: 'Last seq to read.' },
      aroundSeq: { type: 'integer', description: 'Read a window centered on this seq.' },
      aroundText: { type: 'string', description: 'Read a window around the newest message containing this text.' },
      detail: { type: 'string', enum: ['compact', 'full'], description: 'compact (default): messages and tool names; full: also tool arguments, results and reasoning.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { text: { type: 'string', required: true } } },
      render: (_args, value) => [{ type: 'text', text: value.text }],
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      const opened = await open(exec.signal)
      try {
        const around = args.aroundSeq !== undefined ? { seq: args.aroundSeq } : args.aroundText !== undefined && args.aroundText !== '' ? { text: args.aroundText } : undefined
        const text = await readSource(opened.log, {
          fromSeq: args.fromSeq,
          throughSeq: args.throughSeq,
          around,
          detail: args.detail === 'full' ? 'full' : 'compact',
        }, exec.signal)
        return { text }
      } finally {
        opened.release()
      }
    },
  })
}
