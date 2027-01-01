const en = {
  saving: 'Saving note…',
  pictures: 'Saving board image {current} of {total}…',
  saved: 'Saved',
  open: 'Open in Obsidian',
  copy: 'Save another copy',
  earlier: 'Saved on {date}.',
  omitted: 'Some content was omitted. See the note for details.',
  retry: 'Retry',
  disabled: 'The save settings changed. Check the vault and turn on Save to Obsidian.',
  vault: 'Vault not found. Reconnect it in Citer settings.',
  folder: 'Cannot write to the notes folder. Check its name and permissions.',
  full: 'Not enough disk space. Free up some space and try again.',
  empty: 'No lecture or messages to save yet.',
  expired: 'The connection was interrupted. Check the vault before retrying.',
  failed: 'Could not save the note. Check the vault and try again.',
  busy: 'Another note is being saved. Try again when it is done.',
}

const zh: Record<keyof typeof en, string> = {
  saving: '正在保存笔记…',
  pictures: '正在保存板书（{current}/{total}）…',
  saved: '已存入',
  open: '在 Obsidian 中打开',
  copy: '再存一份',
  earlier: '{date}存过一次。',
  omitted: '有些内容未能保存，详见笔记。',
  retry: '重试',
  disabled: '保存设置已更改。请检查笔记库并开启“存进 Obsidian”。',
  vault: '找不到笔记库，请在 Citer 设置里重新连接。',
  folder: '无法写入笔记文件夹，请检查文件夹名称和写入权限。',
  full: '磁盘空间不足，请腾出空间再试。',
  empty: '这个 Topic 还没有可保存的讲解或消息。',
  expired: '连接中断，请先检查笔记库再重试。',
  failed: '未能保存笔记，请检查笔记库后重试。',
  busy: '正在保存另一份笔记，请稍后再试。',
}

export const dictionaries = { en, zh }

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap { citeciterNotes: keyof typeof en }
}
