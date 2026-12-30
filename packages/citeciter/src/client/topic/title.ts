/**
 * The one title a Topic shows everywhere: its catalog row. The host Session title is never a stand-in, because until
 * a written title arrives it is DSH's first prompt cut at 40 bytes, which can be a bare Session id.
 * @param row - the Topic's catalog row, if the list has arrived.
 * @param untitled - the localized name of a Topic nothing was sent to yet.
 * @returns the title.
 */
export function topicTitle(row: { readonly title: string } | undefined, untitled: string): string {
  return row?.title.trim() || untitled
}
