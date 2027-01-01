/** The `read_source_session` tool: seq-addressed reads of the Topic's own source conversation only. */
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { SourceLog } from '../evidence.ts'
import { readSource, WINDOW_CHARS, type Attached } from '../source-reader.ts'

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
 * @param host.keepsLongResults - whether DSH saves a result too long to show; without that a range ends early and says where to go on.
 * @param host.pathOf - path of the copy DSH keeps of a picture or file.
 * @returns the tool definition to register on the Topic agent.
 */
export function readSourceTool(open: (signal: AbortSignal) => Promise<OpenedSource>,
  host: { readonly keepsLongResults: () => boolean; readonly pathOf: (block: Attached) => string | undefined }) {
  return defineTool({
    name: READ_SOURCE_TOOL,
    description: 'Read the source conversation of this Topic as Markdown, one heading per message with its event seq. '
      + 'Without arguments you get all of it; fromSeq/throughSeq give a range, aroundSeq or aroundText the messages around one place. '
      + 'Messages are never shortened. A long answer shows its beginning and end and names a file that holds the whole text: read or grep that file for the rest.',
    host: 'independent',
    parameters: {
      fromSeq: { type: 'integer', description: 'First seq to read.' },
      throughSeq: { type: 'integer', description: 'Last seq to read.' },
      aroundSeq: { type: 'integer', description: 'Read a window centered on this seq.' },
      aroundText: { type: 'string', description: 'Read a window around the newest message containing this text.' },
      detail: { type: 'string', enum: ['compact', 'full'], description: 'compact (default): every message, and one line for the tool calls in between; full: also their arguments and results, and the reasoning.' },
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
        }, exec.signal, { pathOf: host.pathOf, ...!host.keepsLongResults() && { range: WINDOW_CHARS } })
        return { text }
      } finally {
        opened.release()
      }
    },
  })
}
