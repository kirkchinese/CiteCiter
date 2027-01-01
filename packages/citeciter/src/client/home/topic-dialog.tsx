/** Dialog markup is needed only when the workspace has been opened or a Topic menu action is chosen. */
import { useState } from 'react'
import type { DialogHostProps, TopicDialog } from '../menus.tsx'
import type { TopicWords } from '../topic/locale.ts'
import { Button, Dialog, TextInput } from '../ui/controls.tsx'

export function TopicDialogBody({ dialog, useDocumentPortal, close, rename, remove, t }: Omit<DialogHostProps, 't'> & { t: TopicWords; dialog: NonNullable<TopicDialog> }) {
  const portal = useDocumentPortal()
  const [title, setTitle] = useState(dialog.topic.title)
  const [busy, setBusy] = useState(false)
  const run = (work: () => Promise<boolean>): void => {
    setBusy(true)
    void work().then((done) => {
      if (done) close()
      else setBusy(false)
    })
  }
  if (dialog.kind === 'rename') {
    const submit = (): void => {
      const next = title.trim()
      if (next === '' || next === dialog.topic.title) {
        close()
        return
      }
      run(() => rename(dialog.topic.topicId, next))
    }
    return (
      <Dialog open title={t('dialog.renameTitle')} closeLabel={t('dialog.close')} onClose={close} portal={portal} footer={(
        <>
          <Button size="sm" variant="outline" onClick={close}>{t('dialog.cancel')}</Button>
          <Button size="sm" variant="primary" disabled={busy || title.trim() === ''} onClick={submit}>{t('dialog.renameConfirm')}</Button>
        </>
      )}>
        <TextInput
          data-dialog-autofocus=""
          aria-label={t('home.renameLabel')}
          value={title}
          maxLength={200}
          onChange={(event) => { setTitle(event.target.value) }}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) submit() }}
        />
      </Dialog>
    )
  }
  return (
    <Dialog open title={t('dialog.deleteTitle')} closeLabel={t('dialog.close')} onClose={close} portal={portal} footer={(
      <>
        <Button size="sm" variant="outline" data-dialog-autofocus="" onClick={close}>{t('dialog.cancel')}</Button>
        <Button size="sm" variant="danger" disabled={busy} onClick={() => { run(() => remove(dialog.topic)) }}>{t('dialog.deleteConfirm')}</Button>
      </>
    )}>
      <p>{t('dialog.deleteBody')}</p>
      <p>{t('dialog.deleteId', { id: dialog.topic.topicId })}</p>
    </Dialog>
  )
}
