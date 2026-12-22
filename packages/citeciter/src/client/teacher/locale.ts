/** The prompt is editable user text, not a hidden instruction. */
export const teacherEn = {
  'teacher.close': 'Close',
  'teacher.review': 'Review · {count}',
  'teacher.title': 'Review the evidence',
  'teacher.recovered': 'Command failed, then succeeded: {subject}',
  'teacher.revised': 'Edited again: {subject}',
  'teacher.corrected': 'The assistant signalled a correction',
  'teacher.interface': 'Interface or configuration edit: {subject}',
  'teacher.prompt': 'What changed here? Cite the source event numbers, separate evidence from assumptions, and suggest one test that could disprove the explanation.',
  'teacher.size': 'Draft addition: {bytes} / {limit} UTF-8 bytes. Excludes Topic history and tools.',
  'teacher.dismiss': 'Dismiss',
  'teacher.draft': 'Add to Topic draft',
  'teacher.failed': 'Could not add this review. Check the Topic draft and try again if needed.',
  'teacher.expired': 'This marker expired. Choose another one.',
}

export const teacherZh: Record<keyof typeof teacherEn, string> = {
  'teacher.close': '关闭',
  'teacher.review': '复盘 · {count}',
  'teacher.title': '复盘证据',
  'teacher.recovered': '命令先失败，后成功：{subject}',
  'teacher.revised': '再次修改了同一文件：{subject}',
  'teacher.corrected': '助手明确更正了说法',
  'teacher.interface': '改动了接口或配置：{subject}',
  'teacher.prompt': '这里发生了什么变化？请引用来源事件编号，区分证据和推测，再给出一个能推翻这个解释的测试。',
  'teacher.size': '新增草稿：{bytes} / {limit} 字节（UTF-8）。不含 Topic 历史和工具。',
  'teacher.dismiss': '忽略这条',
  'teacher.draft': '加入 Topic 草稿',
  'teacher.failed': '未能加入复盘内容。请检查 Topic 草稿，必要时再试。',
  'teacher.expired': '这条标记已过期，请选择其他标记。',
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    citeciterTeacher: keyof typeof teacherEn
  }
}
