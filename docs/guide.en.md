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

A new Topic keeps the source conversation's working folder at creation, even if the source later switches folders.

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

Open **Settings → Citer → Entry points**. Separate switches control the selection menu, replies, file changes, conversation header, session panel and file actions. All are on by default.

Expand **Selection actions**. Edit **Explain**, **Give an example** or **Check it**, or choose **Add action**. For example, name an action “Counterexample” and give it the prompt “Show the smallest example where this claim fails.”

- **Draft** puts the quote and prompt in the Topic composer. You can add context or remove the quote before sending.
- **Send** submits the selection and prompt as soon as you choose the action. Setting **Explain** to **Send** also affects the button below replies.

A busy Topic or unavailable model can prevent a direct send. If the connection drops and you're unsure what went through, check the Topic first. Citer doesn't resend automatically because a duplicate could cost you twice.

## Choose a model and permissions

Choose **Settings → Citer → Topics → Default model** to pick a model for new Topics only. By default, Citer uses the main conversation's model. If the source has no selection, Citer uses the DSH default.

**Model recommendation (December 2026):** For lectures and papers, try DeepSeek Flash as Citer's default model. In our comparison, Flash gave clearer explanations and answered faster than DeepSeek V4 Pro. For the same PDF page, Flash received the page image, while V4 Pro received only text.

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

After closing the Blackboard, reopen it from the Topic header or list. The board button appears only for Topics with a lecture. In the same window, the lecture reopens paused where you left it. After a page reload it returns to the start; press the play button in the middle of the board to watch it again. To replay one particular explanation, choose **Play on the board** on its card.

## Turn on voice narration

Click the speaker in the playback controls, read the billing notice and choose **Enable**. DSH sends narration text to its speech service, **billed per character**. This switch mirrors **Settings → Citer → Blackboard** and affects all boards. It's off by default.

Enabling narration during playback starts it at the current beat. If the browser blocks audio, choose **Allow sound**. For a service error, check the indicated cause, such as the DSH Read Aloud bundle, sign-in or quota, then choose **Retry**. Captions work without audio.

Only one window narrates a given Topic at a time to avoid duplicate playback. Click **Play** or the speaker in the window where you want the sound. Closing the speaking board or disconnecting releases audio for other windows.

When you switch tabs or hide the window, audible narration continues. Silent playback pauses automatically and resumes when you return. If you paused the lecture yourself, it stays paused.

## Watch the Blackboard on a second screen

This works only when **DSH and the browser run on the same computer**. It doesn't support a remote DSH host or a link shared with another device.

1. In DSH, choose **Open in browser** in the board's playback controls. Move the browser window to your second screen and use fullscreen if you like.
2. The browser shows the lecture and its materials, not the Topic conversation or composer. New beats arrive live, but playback position and speed are independent. For code lectures, switch to the Editor to explore the saved code.
3. For audio, enable narration in DSH first, then click the speaker in the browser. This transfers the sound. Only one window speaks per Topic.
4. Question cards appear with the configured countdown. **Answer in DSH.** The second screen is for viewing only.

Closing the DSH board doesn't stop the browser player. To end access immediately, choose **Stop sharing** on the DSH board. Opening another browser view replaces the first one. After a disconnect, refresh within 30 seconds or reopen the player from DSH.

## Answer a Blackboard question

Choose an option or enter text and choose **Answer**. The lecture continues immediately and briefly shows any feedback. Choose **Continue** to skip. Hovering over the card or moving keyboard focus into it pauses the countdown.

Unanswered questions advance after 30 seconds by default. A simple **Continue when ready** pause lasts 10 seconds. Set **Settings → Citer → Blackboard → Continue after a question** to 15, 30 or 60 seconds. **Wait for me** turns off both countdowns.

Answering doesn't call the model. Citer saves your answer on the host and sends it with your next message in **that same Topic**. Delete it under **My profile → Pending answers** to cancel. Skips and timeouts don't record an answer.

## Walk through a code change

Suppose the assistant fixed autosave. Which line stops a late response from overwriting your draft? Could a retry still overwrite it?

Find the reply in the main conversation. When DSH recorded file changes, **Explain these changes** appears below the file list. **For small changes, clicking it immediately starts a new Topic and sends code to the model, using tokens.** Choose **Select files** first to check the scope and model.

1. Check the files, line counts and model. The picker opens automatically for 12 or more files or 800 or more lines added and deleted combined. Generated files start unchecked; you can select them.
2. Select the changes to explain and choose **Start lecture**. Each lecture can include up to 40 files and 1,500 changed lines. Long changes may be cut short.
3. The model receives selected code changes and excerpts from that turn. The list shows only names and line counts for unchecked, protected, binary or oversized files. To find affected callers, the model can read other workspace code. **Unchecking a file isn't an access restriction.**

The lecture displays code saved when the lecture started. **Changed sections only** means the saved copy doesn't include the entire file.

| Goal | Action |
| --- | --- |
| Find the check that blocks a stale response | Follow the highlighted line on the board. A line number marked **(before)** belongs to the old code. Switch to **Editor** to compare versions without losing your place or narration. |
| Explore another file | Scroll, choose a file or click a line in the Editor to pause. Press `F8` for the next change or choose **Back to lecture** to resume. |
| Check the original reason | **Why this change?** jumps to the main conversation. It appears only when Citer can verify the quote. |
| Review affected callers | Under **Affected code**, the model labels each location **Check** or **No change needed**. |
| Ask about a line | Choose **Ask about this line** and check the path, line number and code in the draft. **Open file** shows the current file. Removed lines don't jump to unrelated new lines. |
| Continue in the main conversation | **Send back to main chat** inserts a summary and affected locations in the main composer. Review and send it yourself. |

**Citer checks code lines, quotes and affected locations. The model explains what went wrong, whether the fix works and what else needs changing. It can be wrong.**

![The Editor shows the old and new autosave code side by side, with a card pointing at the new check on line 8](../assets/docs/change-editor.en.webp)

**Already explained · Open** reopens the saved lecture without a new model request. For another lecture, choose **Select files → Explain again**. If DSH loses a comparison after a restart, Citer tries to reconstruct edits from the conversation log. Shell commands and unrecoverable edits are missing.

Choose a default view under **Settings → Citer → Blackboard → Open code lectures in**. The initial choice is the board. Switching views in DSH updates that preference; switching on the second screen affects only that screen. Hide the action under **Settings → Citer → Entry points**.

## Review and edit your profile

Choose **My profile** in an open Topic's menu or go to **Settings → Citer → Profile**. Change your background and teaching style in [Teaching settings](#choose-a-teaching-style).

**All Topics share one profile.** If you say “I've written C for ten years but I'm new to React,” the model can record that under **About me**. It can also note when you explain a concept yourself or keep getting stuck at the same step.

Citer always uses your background and general preferences. It matches your question and quotes against subject notes locally. Similar wording can bring relevant points into the model's context. Very different phrasing may miss a match.

**Allow Citer to update my learning notes** is on by default. The model can update notes only in a turn you start, with changes visible in the conversation. Turning this off keeps existing notes readable but prevents model edits. You can still edit them yourself.

Under **Subjects**, open a subject to see **Still unclear** first. Points show dates and evidence such as **You said so** or **You applied it**. A filter appears above 20 points. Edit or delete individual points, or delete the subject.

**Review profile** prepares a draft in a new Topic. When sent, it asks the model to list duplicates and contradictions and wait for your approval before editing. **Delete profile and focus** doesn't erase subject notes. Deleting points doesn't rewrite earlier conversations.

**Also use the main agent’s memory** is off by default. When enabled, Citer searches only the current project's user and feedback notes. Matching excerpts go to the Topic model and use extra tokens. Access is read-only. You can't turn it on where Citer finds no project memory, but you can always turn it off.

## Connect an Obsidian vault

1. Find **Obsidian vault** under **Settings → Citer → Profile**. No vault is connected by default.
2. Choose a detected vault or enter the absolute path of its folder on the DSH host. Choose **Save**.
3. Try “Check my notes first, explain sampling frequency and link to the note.” You can follow the link if your local Obsidian app can access that path.

The model can look up notes but cannot edit them. Citer doesn't copy or index the whole vault. **The model provider receives the vault path and excerpts the model reads.** Connect only a vault you're willing to share with that provider.

Choose **Disconnect** in the same settings when you're done. Excerpts already sent remain in the Topic history.

## Save to Obsidian

**Saving makes no model call and uses no tokens.** Connect a vault under **Settings → Citer → Profile**, then enable **Save to Obsidian**. It's off by default. **Notes folder in vault** defaults to `Citer`; you can change it.

1. Choose **Save to Obsidian** in the Topic menu or on the card at the end of a lecture.
2. Choose **Open in Obsidian** after saving. The note is a Markdown file. Board images go in the `attachments` subfolder beside it.
3. To keep a newer version, choose **Save another copy**. Citer creates files without overwriting existing notes.

Each scene includes the board, narration, code locations, questions and recorded answers where available. Your conversation follows, without tool calls or reasoning. Paper Topics and other Topics without a board save just the conversation. The note flags missing images or omitted text.

## Open and annotate a document

Open **Library** from the Topic list or an open Topic's menu. Choose **Import** and select a PDF, Markdown document or text file. Importing copies the file to the DSH host. Later edits to the original won't change this copy.

For a workspace file, choose **Read with Citer** in the file menu or preview header. Previewing alone doesn't add it to the Library. Citer saves a copy when you ask, quote, annotate, start marking key points or select passages for comparison. You can also choose **Save copy**.

PDFs can have up to 5,000 pages and be up to 128 MiB. If a PDF won't open, check the Reader's message for encryption, copying restrictions or damage.

Use **Contents** and **Find** to navigate. In PDFs, jump by page number or label, fit the width, zoom and rotate. In narrow windows, look under **⋯** for zoom, search, annotations, area selection and contents. Search may miss text during indexing or on pages without a text layer.

Select a passage and choose **Highlight**. To add your thoughts, choose **Note**, enter text and choose **Save note**. Open **Annotations** to revisit or delete a mark. The Library saves your reading position.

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

## Find the key points in a paper

Suppose you want to know what an experiment measured and when its conclusions apply. Start with the pages covering the experiment and results, not the whole paper.

1. In the PDF Reader, choose **Key points**. If there are already marks, use **⋯ → Mark another part…** instead. Choose **This page**, **This section**, **Pages** or **Whole document**, up to 40 pages per run. Without a usable outline, start with the current page.
2. Check the pages, model, pages without text, token estimate and usage limit. **Choosing Start creates a Topic and calls the model.**
3. Marks appear on the original pages as they are read. Select a mark to expand its numbered card, or a card to return to the passage. Press `J` for the next mark and `K` for the previous one.

**Key points** and **Compare code** both show two token counts. The first estimates usage, usually within a third of the actual total. A run can use twice the estimate, for example when the model keeps searching the code. The second is the limit for this run. Citer stops automatically at the limit and keeps the marks or matches so far.

On one paper, Flash used about 20,000 tokens for one page and 190,000 for 15 pages. These totals include cached input and output, not a fixed rate per page.

Blue marks methods and definitions; orange marks questions, reasons and pitfalls. Green indicates details or examples, magenta results or theorems, and grey limits or terms. Each card also names its category. Numbers link cards to passages, not importance.

In our sample, the quotes and locations Citer accepted matched the page. **About one in ten explanations by Flash was imprecise**, for example mistaking correlation for causation or omitting a condition.

Compare important numbers and claims with the original page. When you see **Check the numbers against the page**, verify signs, decimal points and formulas. PDF text can disagree with the image. If no page has usable text, select an area to ask about the scan.

| Card action | Result |
| --- | --- |
| Ask about this | Quotes the passage in the Topic that created these marks. Add your own question. |
| Save to my notes | Adds the card to this document's **Annotations**, not Obsidian. |
| Explain on the board | Puts the passage and a request for a lecture in a Topic draft for you to send. |

**Stop** keeps marks already made. If nothing on these pages needed a mark, choose **Try other pages**.

Open **⋯ → Mark another part…**. Under **Saved marks**, each group lists its pages, count and date. Choose **Show** to view a group. **Hide** returns to the original page without switching to another group.

You can delete each group separately. Check its pages and count before confirming: **this also deletes the Topic and its conversation**, not the document.

## Compare a paper with code

The paper specifies a sample standard deviation. Does the implementation divide by `n` or `n − 1`? Open the PDF from a conversation with a local working folder and choose **Compare code**.

1. Choose **Start comparing** to open the panel, then select a section or page range. Alternatively, select text and choose **Compare code** from the selection actions. You can pick up to 12 passages.
2. Select the folder containing the implementation. **This is a starting point, not an access boundary.** The model can read other workspace code.
3. Check the range, model, token estimate and limit, then choose **Start comparing**. Each run covers up to 40 pages. For picked passages, the model can read only the pages they touch. Picking pages 2 and 30 grants access to those two whole pages, not the pages between them.

Matching colors connect the passage to code. Choose **Open** to see the workspace file. Citer checks the passage location, file and line numbers. The model judges whether they match.

| Verdict | Meaning |
| --- | --- |
| Same | The implementation follows this passage. |
| Written differently | The model thinks the two forms do the same thing. |
| Differs | The model sees a discrepancy. Compare the conditions and parameters on the indicated lines. |
| Not found | No match in the files searched. Expand the list to check coverage before concluding that the project lacks an implementation. |
| Not in the paper | The implementation adds a step the selected text doesn't describe. |

At the usage limit, Citer keeps existing matches. Choose **Try a smaller range**. If no files were readable, check the folder and read access, then choose **Try another folder**. If no implementation was found, expand **Files checked** to see whether to search a different folder.

Under **Saved comparisons**, you can show, hide or delete individual groups. Deleting a group removes its Topic and conversation, not your code or the document.

![A sentence about 168-minute windows in the paper, next to lines 8 to 12 of sampling.py that implement it](../assets/docs/paper-code.en.webp)

Paper shown: Kross et al. (2013), [*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841), PLOS ONE, CC BY.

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

Ordinary Topics can look up only their own source conversation. Document grants limit the Reader, not other DSH tools. Turning off codebase change reports doesn't block these tasks when you start them explicitly.

| New Topic | What the model can receive or read | What Citer keeps with the Topic |
| --- | --- | --- |
| Code lecture | Selected code changes, turn excerpts and file list. It can read source messages and workspace code, but not the web. Writes require a permission change in this Topic. | Saved changes and related files. Citer may keep whole files when verified, otherwise only changed sections. |
| Key points | Text in the chosen edition and page range, plus page images when supported. No source conversation or workspace access. | Marks, locations and cards. |
| Compare code | Selected pages and workspace code found. Picking passages grants only their pages, including both pages if a passage spans two. No writes or web access. | Passage locations, code lines and verdicts. |

The profile stores points, dates and supporting evidence. Relevant entries accompany your question to the model. With main agent memory enabled, this includes matching user and feedback notes from the project. Deleting a Topic leaves exported notes and images in your Obsidian vault.
