# Citer user guide

[中文](guide.zh.md) · [Install](../README.en.md#install) · [Glossary](glossary.md)

## Ask about a sentence

If the main conversation is empty, choose a model in its composer, then open **Right sidebar → Citer → New Topic**. Ask there without sending anything in the main conversation. If you already have a reply, try this:

1. Select a sentence in the main conversation and choose **Ask Citer**. That conversation is the source for the new Topic.
2. Check the quote in the sidebar composer. Add a question, such as “You said a request got lost. Which log entry shows that?”
3. Check the model and permissions, then send. Continue in the same Topic to keep the follow-ups out of the main conversation.

For a whole reply, choose **Explain in Citer** below it. This uses the **Explain** action, which prepares a draft by default. Long replies get trimmed, so select the relevant passage directly if it's near the end.

Ask the model to check the source conversation and cite the relevant entries. It can read nearby records without including the entire history in every question. A quote that Citer couldn't locate is an excerpt, not proof of origin.

## Choose a teaching style

On first use, Citer asks how you'd like things explained. To describe your experience, expand **Add background (optional)** before picking a style. For example, “I write Python and I'm new to statistics.” Leave out sensitive details because your background goes to the model with each Topic.

| Choice | Teaching style |
| --- | --- |
| Engineering | Assume the basics, give the conclusion first and explain why. No quizzes unless you ask. |
| Learning | Start from first principles and ask questions along the way. |
| Balanced | Adapt to the question and check understanding when useful. |

Choosing a style saves it immediately without sending a message. **Skip** selects Balanced and discards any background you just typed.

To change it later, open **Settings → Citer → Teaching** or **My profile** in the Topic menu. Select a **Teaching style**. Choose **Save** after editing your background. Your preferences apply with your next message.

- **How often to ask me questions** defaults to **Use teaching style**. Choose **Often**, **Rarely** or **Never** here or in the Topic menu. **Never** skips quizzes but still allows clarifying questions.
- **Lecture length** defaults to **Standard**. Choose **Short** for essentials or **Long** for worked examples and a recap. Longer lectures use more tokens.

## Choose or create a Topic

Choose **Citer** in the conversation header or on the right sidebar's start page. Browse, create and switch Topics in the same Citer tab. The arrow beside a Topic in the session panel also opens it here.

| Goal | Action |
| --- | --- |
| Continue a discussion | Select text in the main conversation and choose **Ask Citer**. It uses the most recent unarchived Topic or creates one. |
| Start a separate discussion | Open the menu beside **Ask Citer** and choose **Ask in new Topic**. |
| Ask without a quote | Choose **New Topic** in the list or at the top of a Topic. |
| Discuss a particular reply | Open its Topic, select text there and choose **Ask Citer**. |
| Compare two Topics | Choose **Open in new tab** from a Topic's menu, then select another Topic in Citer. DSH prefers a separate pane when space allows. |

Before the first reply in the main conversation, **What does this project do?** and **Teach a concept on the blackboard** fill the draft. **Open a PDF or notes** opens the Library directly.

Once there's a reply, a new Topic offers **Explain the latest answer**, **Teach it on the blackboard**, **Find potential problems** and **Quiz me**. These starters only append to the draft, regardless of your selection action settings.

To start fresh each time, choose **New Topic** under **Settings → Citer → Topics → Where to ask**. This affects **Ask Citer** and **Explain in Citer** in the main conversation.

## Find a Topic or its original quote

Click the title to switch Topics or the back arrow to see the list. Both search titles and the beginning of each Topic's first submitted quote, not full transcripts. If a Topic seems missing, check the source conversation and the **Archived** filter.

The header shows details such as start time, turns, duration and token usage. Duration measures time from creation to the last activity, not model compute time. A **From … ↗** link takes you back to the quoted message in the main conversation.

## Check a Topic's context statistics

The Topic list shows token counts and a total across Topics for this source conversation. The total includes closed and archived Topics regardless of search filters. If an older Topic lacks a count, open it to fill in available usage data.

With dsh-context enabled, click the **token count in the Topic header** or choose **Context statistics** from the Topic menu. Choose **Back to chat** to return. The list still shows usage without the plugin.

The separate button that dsh-context adds below replies opens statistics for the **main conversation**. Use the Topic header or menu for the Topic's own numbers.

## Open Citer with the keyboard

These are the default shortcuts. On macOS, use `⌘` for `Ctrl` and `Option` for `Alt`.

| Action | Desktop (Windows and macOS) | Desktop (Linux) | Web (Windows and macOS) |
| --- | --- | --- | --- |
| Open Citer home | `Ctrl+Alt+C` | `Ctrl+Alt+E` | `Ctrl+Shift+E` |
| Focus the recent Topic's composer | `Ctrl+Alt+Q` | `Ctrl+Alt+I` | `Ctrl+Alt+Q` |

The second shortcut neither quotes nor sends anything. It creates a Topic if needed. If another command has the same shortcut, search for Citer in DSH's shortcut settings.

## Customize selection actions

Open **Settings → Citer → Entry points**. Separate switches control the selection menu, reply action, conversation header, session panel and file actions. All are on by default.

Expand **Selection actions**. Edit **Explain**, **Give an example** or **Check it**, or choose **Add action**. For example, name an action “Counterexample” and give it the prompt “Show the smallest example where this claim fails.”

- **Draft** puts the quote and prompt in the Topic composer. You can add context or remove the quote before sending.
- **Send** submits the selection and prompt as soon as you choose the action. Setting **Explain** to **Send** also affects the button below replies.

A busy Topic or unavailable model can prevent a direct send. If the connection drops and you're unsure what went through, check the Topic first. Citer doesn't resend automatically because a duplicate could cost you twice.

## Choose a model and permissions

Choose **Settings → Citer → Topics → Default model** to pick a model for new Topics only. By default, Citer uses the main conversation's model. If the source has no selection, Citer uses the DSH default.

If you see **Choose a model**, open the Topic and select an available model in the composer. Citer doesn't silently replace an unavailable model.

New Topics start read-only. Disable **Start new Topics read-only** to inherit the source conversation's permissions when available. You can change permissions in each Topic's composer. DSH sandbox and approval rules still apply.

## Control codebase change reports

Suppose you discussed autosave in a Topic and then changed the save logic. When you ask “Could this fix still fail?” in the same Topic, Citer tells the model which files changed.

Open **Settings → Citer → Topics → Codebase changes** or use the Topic menu. Both controls change the same setting for all Topics.

| Mode | What the model provider receives when you send a message |
| --- | --- |
| Off | No workspace check or change report. |
| Files (default) | A file list without code. The model can still request diffs for listed files by name. |
| Diffs | The list plus excerpts of code before and after changes. This uses more tokens, and long reports are cut short. |

The check runs only when you send a Topic message. The first successful Git check sets a baseline. Citer then compares net changes between messages, not every save. The check doesn't modify your repository.

If you cancel before the message reaches the Topic log, the baseline stays put. The next submission checks those changes again.

The list includes file paths, change types, available line counts and likely sources. If both the main conversation and the Topic edited a file, the report lists both when known. It can't always identify who made a change, especially after a DSH restart.

The report lists names only for files such as `.env`, `.npmrc` and private keys. This also applies to binary files, files over 2 MiB and files outside the comparison budget.

If Citer detects a password, key or token in either version of a file, it lists only the filename. This includes ordinary configuration files. Neither **Diffs** mode nor a model request reveals that file's diff. Detection uses rules that can miss secrets.

Your message still goes through if Git is missing, the folder isn't a repository or the check times out. DSH records alone can miss outside edits. Ask the model to reread the relevant files if you need to verify the code.

## Use suggested follow-ups

Enable **Suggested follow-ups** under **Settings → Citer → Topics** or in the Topic menu. It's off by default. Starting with your next message, the model can offer two or three questions below a reply. Generating them uses extra tokens in the same response, not another model call.

Clicking a question only adds it to the draft. Edit it and send it yourself. Answers in a strict format or with just a result may omit suggestions. Turning the option off also hides suggestions on earlier replies.

Sending a reply back to the main conversation leaves out suggested questions.

## Bring a conclusion back to the main conversation

Choose **Send to main conversation** below a Topic reply, or select a passage and choose **Send to main**. The quote in the main composer starts with Citer, the Topic title and the time you sent it back. Check it and add instructions before sending.

For example, quote “Both requests read the old value” and add “Please verify that with a concurrency test.” Inserting the quote does not start work in the main conversation.

## Follow a Blackboard lecture and ask about a step

Ask in a Topic: “Draw two timelines on the Blackboard. Show each read and write in order.” Each stretch of narration and its drawing actions form a beat. Playback can start as the model produces beats.

**Settings → Citer → Blackboard → Open the blackboard** defaults to **Beside the Topic**. If the sidebar is too narrow, the board opens in a floating window. Choose **Floating window** to open it that way every time.

Click a narrow docked canvas to enlarge it. Choose **Class mode** for a full-screen view and **Leave class mode** to return. Drag a corner of the floating window to resize it. Make it taller and choose a step in the **Lecture outline** to jump there.

- Drag the timeline or choose **Previous step** and **Next step**. With the Blackboard focused, press Space to toggle playback or the left and right arrow keys to move between beats.
- **Ask about this moment** pauses playback. Check the beat, time, narration and visible board summary in the draft, then add your question.
- Under **Settings → Citer → Blackboard**, adjust automatic opening, captions, speed and motion. **Reduced** keeps the sequence but uses fades and cuts instead of continuous movement.

After closing the Blackboard, reopen it from the Topic header or list. The board button appears only for Topics with a lecture. In the same window, the lecture reopens paused where you left it. To replay a particular explanation from its start, choose **Play on the board** on its card.

## Turn on voice narration

Click the speaker in the playback controls, read the billing notice and choose **Enable**. DSH sends narration text to its speech service, **billed per character**. This switch mirrors **Settings → Citer → Blackboard** and affects all boards. It's off by default.

Enabling narration during playback starts it at the current beat. If the browser blocks audio, choose **Allow sound**. For a service error, check the indicated cause, such as the DSH Read Aloud bundle, sign-in or quota, then choose **Retry**. Captions work without audio.

Only one window narrates a given Topic at a time to avoid duplicate playback. Click **Play** or the speaker in the window where you want the sound. Closing the speaking board or disconnecting releases audio for other windows.

When you switch tabs or hide the window, audible narration continues. Silent playback pauses automatically and resumes when you return. If you paused the lecture yourself, it stays paused.

## Watch the Blackboard on a second screen

This works only when **DSH and the browser run on the same computer**. It doesn't support a remote DSH host or a link shared with another device.

1. In DSH, choose **Open in browser** in the board's playback controls. Move the browser window to your second screen and use fullscreen if you like.
2. The browser shows only the lecture, not the Topic conversation or composer. New beats arrive live, but playback position and speed are independent. Pause, rewind or jump through the outline.
3. For audio, enable narration in DSH first, then click the speaker in the browser. This transfers the sound. Only one window speaks per Topic.
4. Question cards appear with the configured countdown. **Answer in DSH.** The second screen is for viewing only.

Closing the DSH board doesn't stop the browser player. To end access immediately, choose **Stop sharing** on the DSH board. Opening another browser view replaces the first one. After a disconnect, refresh within 30 seconds or reopen the player from DSH.

## Answer a Blackboard question

Choose an option or enter text and choose **Answer**. The lecture continues immediately and briefly shows any feedback. Choose **Continue** to skip. Hovering over the card or moving keyboard focus into it pauses the countdown.

Unanswered questions advance after 30 seconds by default. A simple **Continue when ready** pause lasts 10 seconds. Set **Settings → Citer → Blackboard → Continue after a question** to 15, 30 or 60 seconds. **Wait for me** turns off both countdowns.

Answering doesn't call the model. Citer saves your answer on the host and sends it with your next message in **that same Topic**. Delete it under **My profile → Pending answers** to cancel. Skips and timeouts don't record an answer.

## Review and edit your profile

Choose **My profile** in an open Topic's menu or go to **Settings → Citer → Profile**. Change your background and teaching style in [Teaching settings](#choose-a-teaching-style).

**All Topics share one profile.** The model receives your teaching style, background and subject index. It reads individual notes on demand. It can add or revise points only during a turn you start, and the changes appear in that Topic.

**Allow Citer to update my learning notes** is on by default. Turn it off to let the model read existing notes without adding or editing points. You can still edit them yourself.

Under **Subjects**, review **Understood**, **Still unclear** and **Preferences**. Edit or delete points, or delete the subject. **Delete profile and focus** clears your background and teaching style, not subject notes. Deleting an entry doesn't rewrite past conversations.

## Connect an Obsidian vault

1. Find **Obsidian vault** under **Settings → Citer → Profile**. No vault is connected by default.
2. Choose a detected vault or enter the absolute path of its folder on the DSH host. Choose **Save**.
3. Try “Check my notes first, explain sampling frequency and link to the note.” You can follow the link if your local Obsidian app can access that path.

Citer uses the vault read-only, without copying or indexing it. **The model provider receives the vault path and excerpts the model reads.** Connect only a vault you're willing to share with that provider.

Choose **Disconnect** in the same settings when you're done. Excerpts already sent remain in the Topic history.

## Open and annotate a document

Open **Library** from the Topic list or an open Topic's menu. Choose **Import** and select a PDF, Markdown document or text file. Importing copies the file to the DSH host. Later edits to the original won't change this copy.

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

1. Enable **Mark moments worth reviewing** under **Settings → Citer → More → Teacher mode**. It's off by default.
2. Stay in the source conversation with Citer, a separate Topic tab, the Reader or the Blackboard open. Only new events count, not earlier history.
3. Choose **Review** below the main composer to see the reason, source entries, excerpt and question. The byte count covers the draft addition, not the cost of the whole request.
4. Choose **Dismiss** or **Add to Topic draft**. Edit the question in the composer. The model runs only when you send it.

Local rules flag events such as a failed command followed by success, repeated edits or an explicit correction. These are leads to check, not proof that an edit fixed a problem. Switching sources or closing the last relevant tab ends the watch.

## Convert earlier data

The Topic list hides the conversion prompt when there's no earlier data. Otherwise, choose **Start conversion** to copy earlier Topics, boards and documents across all source conversations. The originals still use disk space.

Choose **Stop** to interrupt conversion. Starting again skips completed copies. After a complete pass, the list won't prompt again, even if some items failed.

Open **Settings → Citer → More → Earlier Citer data** for the location and reason for each unresolved item. Fix the problem and choose **Retry conversion**. You can also start here if you dismissed the original prompt.

Open a converted Topic. When available, **Restore draft text** puts recovered text in the composer and **Open earlier citation** opens the associated document. Some drafts and links won't transfer. Earlier boards don't replay their original animations.

## Organize or delete data

Open a Topic's menu in the list. Renaming prevents automatic titles from replacing your choice. Archiving moves the Topic to **Archived**, where **Restore** brings it back.

**Deleting a Topic is permanent.** Citer removes that Topic's log, assets and pending answers and keeps a deletion record. The source conversation, other Topics, shared subject notes, Library and DSH-managed caches are unaffected.

Deleting a Library copy removes its annotations. Topics that cited it keep their excerpts and stored image selections, but citations can no longer reopen the deleted copy.

## Understand data and permissions

Citer stores Topic logs, your learning profile and the Library under `$DSH_HOME/citeciter/v1/` on the DSH host. With remote DSH, that data lives on the remote host. See the [storage layout](architecture.md#storage).

The DSH composer saves the full draft. For Topics without sent messages, Citer stores only a draft status flag in the browser. Preview text stays in the current window's memory. After a reload, reopen the Topic to see the draft.

Topics stay out of the ordinary session list and search results. The host can see a Topic while its tab or Blackboard is open, or while a turn is running. It may appear in `@` suggestions or session tools.

Returning to the list or switching Topics normally unloads the previous Topic immediately. A separate tab, open Blackboard, second-screen session or running turn keeps it loaded. **Settings → Citer → More → Advanced** lets you extend that time. Unloading doesn't erase the conversation.

Citer excludes Topics from DSH session-log uploads and session telemetry. That doesn't make a conversation offline. When you send a question, the model service still receives the question, quotes, relevant history and tool results.

**For sensitive repositories, [turn off codebase change reports](#control-codebase-change-reports) before sending.** Citer keeps comparison snapshots on the host when enabled. Even in **Files** mode, the model can request diffs.

Files with detected passwords, keys or tokens appear by name only. Detection can miss secrets, and filenames can be sensitive too.

Source lookup is limited to the Topic's source conversation. Document grants govern the Reader, not the entire workspace. Other tools allowed by DSH may still read workspace files or web pages.
