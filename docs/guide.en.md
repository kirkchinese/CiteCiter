# Citer user guide

[中文](guide.zh.md) · [Install](../README.en.md#install) · [Glossary](glossary.md)

## Ask about a sentence

1. Select a sentence in the main conversation and choose **Ask Citer**. That conversation is the source for the new Topic.
2. Check the quote in the sidebar composer. Add a question, such as “You said a request got lost. Which log entry shows that?”
3. Check the model and permissions, then send. Continue in the same Topic to keep the follow-ups out of the main conversation.

For a whole reply, choose **Explain in Citer** below it. This uses the **Explain** action, which prepares a draft by default. Long replies get trimmed, so select the relevant passage directly if it's near the end.

Ask the model to check the source conversation and cite the relevant entries. It can read nearby records without including the entire history in every question. A quote that Citer couldn't locate is an excerpt, not proof of origin.

## Choose or create a Topic

Choose **Citer** in the conversation header or on the right sidebar's start page. The home tab lists Topics for this source conversation only. To find an older question, return to its source and check **Archived**.

| Goal | Action |
| --- | --- |
| Continue a discussion | Select text in the main conversation and choose **Ask Citer**. It uses the most recent unarchived Topic or creates one. |
| Start a separate discussion | Open the menu beside **Ask Citer** and choose **Ask in new Topic**. |
| Ask without a quote | Choose **New Topic** on the Citer home tab. |
| Discuss a particular reply | Open its Topic, select text there and choose **Ask Citer**. |

These are the default shortcuts. On macOS, use `⌘` for `Ctrl` and `Option` for `Alt`.

| Action | Desktop (Windows and macOS) | Desktop (Linux) | Web (Windows and macOS) |
| --- | --- | --- | --- |
| Open Citer home | `Ctrl+Alt+C` | `Ctrl+Alt+E` | `Ctrl+Shift+E` |
| Focus the recent Topic's composer | `Ctrl+Alt+Q` | `Ctrl+Alt+I` | `Ctrl+Alt+Q` |

The second shortcut neither quotes nor sends anything. It creates a Topic if needed. If another command has the same shortcut, search for Citer in DSH's shortcut settings.

## Customize selection actions

Open **Settings → Citer → Selection actions**. Edit **Explain**, **Give an example** or **Check it**, or choose **Add action**. For example, name an action “Counterexample” and give it the prompt “Show the smallest example where this claim fails.”

- **Draft** puts the quote and prompt in the Topic composer. You can add context or remove the quote before sending.
- **Send** submits the selection and prompt as soon as you choose the action. Setting **Explain** to **Send** also affects the button below replies.

A busy Topic or unavailable model can prevent a direct send. If the connection drops and you're unsure what went through, check the Topic first. Citer doesn't resend automatically because a duplicate could cost you twice.

## Choose a model and permissions

Under **Settings → Citer → Topics**, enter a default model as `provider/model`. Leave it blank to use the model selected in the source conversation. If the source has no selection, Citer uses the DSH default.

If you see **Choose a model**, open the Topic and select an available model in the composer. Citer doesn't silently replace an unavailable model.

New Topics start read-only. Disable **Start new Topics read-only** to inherit the source conversation's permissions when available. You can change permissions in each Topic's composer. DSH sandbox and approval rules still apply.

## Bring a conclusion back to the main conversation

Choose **Send to main conversation** below a Topic reply, or select a passage and choose **Send to main**. Return to the source conversation, check the quote in the composer and add instructions before sending.

For example, quote “Both requests read the old value” and add “Please verify that with a concurrency test.” Inserting the quote does not start work in the main conversation.

## Follow a Blackboard lecture and ask about a step

Ask in a Topic: “Draw two timelines on the Blackboard. Show each read and write in order.” Each stretch of narration and its drawing actions form a beat. Playback can start as the model produces beats.

By default, the Blackboard opens beside the Topic when a lecture starts. In a narrow sidebar, the tabs share a pane. To revisit the lecture, choose **Play on the board** in its card or **Open board** from the Topic tab menu.

- Drag the timeline or choose **Previous step** and **Next step**. With the Blackboard focused, press Space to toggle playback or the left and right arrow keys to move between beats.
- **Ask about this moment** pauses playback. Check the beat, time, narration and visible board summary in the draft, then add your question.
- Under **Settings → Citer → Blackboard**, adjust automatic opening, captions, speed and motion. **Reduced** keeps the sequence but uses fades and cuts instead of continuous movement.

Voice narration is off by default. Enabling it sends narration text to the speech service configured in DSH, which charges per character. If the service is unavailable, you can still follow the captions silently.

## Open and annotate a document

Open **Library** from Citer home, choose **Import** and select a PDF, Markdown document or text file. Importing copies the file to the DSH host. Later edits to the original won't change this copy.

For a workspace file, choose **Read with Citer** in the file menu or preview header. Previewing alone doesn't add it to the Library. Citer saves that version when you choose **Save copy**, ask, quote or highlight.

Use **Contents** and **Find** to navigate. In PDFs, you can jump by page number or label, fit the width, zoom and rotate. Search results may be incomplete during indexing or on pages without a text layer.

Select a passage and choose **Highlight**, or type a **Note** first and then choose **Highlight**. Open **Annotations** to revisit or delete a mark. The Library saves your reading position.

## Control what the model can read

Select text in the Reader, or choose **Select area** and drag a rectangle on a PDF. Check the excerpt or image preview and the listed pages or blocks. Review Markdown excerpts for source text such as link destinations before sending.

Choose the recent Topic or a new one, then choose an action:

| Action | Document access after sending |
| --- | --- |
| Quote | Shares only the excerpt or selected image, without surrounding content. |
| Ask Citer | Also permits reading the selected PDF pages or text blocks. Even a single sentence can grant access to other text on its page. |

Both actions prepare a draft. Access takes effect only when you send the matching quote. **Quote** doesn't revoke earlier grants in that Topic. To separate two readings, start a new Topic.

Diagrams and scans need a model that accepts images. A selected image is linked to its quote, not shown as an ordinary attachment. Keep the Reader visible if the model needs another view of the page so it can be rendered.

Ask the model for a document citation. If the reply contains a verifiable citation, choose its button below the reply to return to the source. The highlighted evidence may be longer than your original selection.

## Review with Teacher mode

1. Enable **Mark moments worth reviewing** under **Settings → Citer → Teacher mode**. It's off by default.
2. Stay in the source conversation with Citer home, a Topic, the Reader or the Blackboard open. Only new events count, not earlier history.
3. Choose **Review** below the main composer to see the reason, source entries, excerpt and question. The byte count covers the draft addition, not the cost of the whole request.
4. Choose **Dismiss** or **Add to Topic draft**. Edit the question in the composer. The model runs only when you send it.

Local rules flag events such as a failed command followed by success, repeated edits or an explicit correction. These are leads to check, not proof that an edit fixed a problem. Switching sources or closing the last relevant tab ends the watch.

## Convert earlier data

Choose **Start conversion** on Citer home. This covers earlier Topics, boards and documents across all source conversations, not just the one on screen. Conversion creates copies, so the originals still use disk space.

Choose **Stop** or close the home tab to interrupt conversion. Starting again skips completed copies. Check the copied and skipped counts at the end. If anything was skipped, check the data folder and choose **Continue conversion**.

Open a converted Topic. When available, **Restore draft text** puts recovered text in the composer and **Open earlier citation** opens the associated document. Some drafts and links won't transfer. Earlier boards don't replay their original animations.

## Organize or delete data

Open a Topic's menu on Citer home. Renaming prevents automatic titles from replacing your choice. Archiving moves the Topic to **Archived**, where **Restore** brings it back.

**Deleting a Topic is permanent.** Citer removes that Topic's log and assets and keeps a deletion record. The source conversation, other Topics, Library and DSH-managed caches are unaffected.

Deleting a Library copy removes its annotations. Topics that cited it keep their excerpts and stored image selections, but citations can no longer reopen the deleted copy.

## Understand data and permissions

Citer stores data under `$DSH_HOME/citeciter/v1/` on the DSH host, not just in your browser. With remote DSH, Library copies live on the remote host. See the [storage layout](architecture.md#storage).

Topics stay out of the ordinary session list and search results. The host can see a Topic while its tab or Blackboard is open, or while a turn is running. It may appear in `@` suggestions or session tools.

By default, a Topic unloads when both tabs close and its turn has finished. **Settings → Citer → Advanced** lets you keep it loaded longer. Unloading doesn't erase the conversation.

Citer excludes Topics from DSH session-log uploads and session telemetry. That doesn't make a conversation offline. When you send a question, the model service still receives the question, quotes, relevant history and tool results.

Source lookup is limited to the Topic's source conversation. Document grants govern the Reader, not the entire workspace. Other tools allowed by DSH may still read workspace files or web pages.
