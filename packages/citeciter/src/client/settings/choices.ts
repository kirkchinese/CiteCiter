/** Option labels the Topic menu and the settings page share, so both name a choice the same way. */
export const choiceEn = {
  'settings.questions': 'How often to ask me questions',
  'settings.focus': 'Use teaching style',
  'settings.often': 'Often',
  'settings.few': 'Rarely',
  'settings.none': 'Never',
  'settings.followUps': 'Suggested follow-ups',
  'settings.workspaceChanges': 'Codebase changes',
  'settings.files': 'Files',
  'settings.diffs': 'Diffs',
  'settings.off': 'Off',
  'settings.saveFailed': 'Could not save: {message}',
}

export const choiceZh: Record<keyof typeof choiceEn, string> = {
  'settings.questions': '提问频率',
  'settings.focus': '跟随讲解方式',
  'settings.often': '经常',
  'settings.few': '偶尔',
  'settings.none': '不提问',
  'settings.followUps': '建议追问',
  'settings.workspaceChanges': '代码库感知',
  'settings.files': '文件清单',
  'settings.diffs': '逐行改动',
  'settings.off': '关闭',
  'settings.saveFailed': '无法保存：{message}',
}
