import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'

const en = {
  library: 'Library', title: 'Reader', importFile: 'Import', remove: 'Delete', cancel: 'Cancel', confirm: 'Delete this copy? Topic citations will remain.',
  empty: 'Import a PDF, Markdown document or text file to get started.', disclosure: 'Files are copied to the Citer library on the host.',
  loading: 'Opening…', failed: 'Could not open this document. It may have changed, been deleted or be unsupported.',
  failedAction: 'This action could not be completed. Check the source and try again.', retry: 'Retry',
  transient: 'Workspace preview. Asking, quoting or highlighting saves this version to the library.', save: 'Save copy',
  outline: 'Contents', find: 'Find', notes: 'Annotations', back: 'Back', next: 'More results', none: 'No matches',
  page: 'Page or label', line: 'Block', go: 'Go', fit: 'Fit', rotate: 'Rotate', area: 'Select area', clear: 'Dismiss',
  zoomIn: 'Zoom in', zoomOut: 'Zoom out', ask: 'Ask Citer', quote: 'Quote', highlight: 'Highlight', note: 'Note',
  current: 'Recent Topic', fresh: 'New Topic', excerpt: 'Quote: excerpt only', access: 'Ask: these pages or blocks',
  region: 'Selected region', noText: 'No usable text layer. Select an area instead.',
  imported: 'Saved to library', unavailable: 'Source unavailable', indexed: 'Indexed', imageOnly: 'without text',
  issue: 'Could not insert a draft. Check the Topic before trying again.', close: 'Close', edit: 'Edit',
} as const
const zh: Record<keyof typeof en, string> = {
  library: '文库', title: '阅读器', importFile: '导入', remove: '删除', cancel: '取消', confirm: '删除这份文档？Topic 中的引用会保留。',
  empty: '导入 PDF、Markdown 或纯文本文件，开始阅读。', disclosure: '文件会复制到宿主上的 Citer 文档库。',
  loading: '正在打开…', failed: '无法打开文档。文档可能已变更、被删除，或格式不受支持。', failedAction: '操作未完成，请检查来源后重试。', retry: '重试',
  transient: '工作区预览。提问、引用或高亮时会把当前版本保存到文档库。', save: '保存副本',
  outline: '目录', find: '查找', notes: '批注', back: '返回', next: '更多结果', none: '未找到匹配内容',
  page: '页码或标签', line: '段落', go: '跳转', fit: '适宽', rotate: '旋转', area: '框选', clear: '取消选择',
  zoomIn: '放大', zoomOut: '缩小', ask: '问 Citer', quote: '引用', highlight: '高亮', note: '笔记',
  current: '最近的 Topic', fresh: '新 Topic', excerpt: '引用：仅选段', access: '提问：可读取所选页或段落',
  region: '框选区域', noText: '没有可用文字，请尝试框选。', imported: '已保存到文档库', unavailable: '原文不可用',
  indexed: '已索引', imageOnly: '无文字', issue: '草稿未能插入，请先核对 Topic 再重试。', close: '关闭', edit: '编辑',
}
export const dictionaries = { en, zh }
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap { citeciterReader: keyof typeof en }
}
export type ReaderT = TranslateNS<'citeciterReader'>
