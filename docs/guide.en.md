# Citer user guide

[中文](guide.zh.md) · [Install](../README.en.md#install) · [Glossary](glossary.md)

## Ask about a sentence

If the main conversation is empty, choose a model in its composer, then open **Right sidebar → Citer → New Topic**. Ask there without sending anything in the main conversation. If you already have a reply, try this:

1. Select a sentence in the main conversation and choose **Ask Citer**. That conversation is the source for the new Topic.
2. Check the quote in the sidebar composer. Add a question, such as “You said a request got lost. Which log entry shows that?”
3. Check the model and permissions, then send. Continue in the same Topic to keep the follow-ups out of the main conversation.

For a whole reply, choose **Explain in Citer** below it. This uses the **Explain** action, which prepares a draft by default. Long replies get trimmed, so select the relevant passage directly if it's near the end.

The first message of a new Topic carries a short briefing: the folders the source conversation works in, their branches and the files it changed last. When the model needs more, it reads the source conversation itself, so the entire history doesn't go into every question. If you ask, it reads all of it, and long messages aren't cut. A quote that Citer couldn't locate is an excerpt, not proof of origin.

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
| Have a passage explained on the Blackboard | Select text and choose **Teach me**. It [sends at once](#follow-a-blackboard-lecture-and-ask-about-a-step), to the same Topic as **Ask Citer**. |
| Start a separate discussion | Open the menu beside **Ask Citer** and choose **Ask in new Topic**. |
| Ask without a quote | Choose **New Topic** in the list or at the top of a Topic. |
| Discuss a particular reply | Open its Topic, select text there and choose **Ask Citer**. |
| Compare two Topics | Choose **Open in new tab** from a Topic's menu, then select another Topic in Citer. DSH prefers a separate pane when space allows. |

Before the first reply in the main conversation, **What does this project do?** and **Teach a concept on the blackboard** fill the draft. **Open a PDF or notes** opens the Library directly.

Once there's a reply, a new Topic offers **Explain the latest answer**, **Teach it on the blackboard**, **Find potential problems**, **Quiz me** and **Find a document and walk me through it**. These starters only append to the draft, regardless of your selection action settings.

To start fresh each time, choose **New Topic** under **Settings → Citer → Topics → Where to ask**. This affects **Ask Citer**, **Teach me** and **Explain in Citer** in the main conversation.

Long messages you send in a Topic show only their first lines. Choose **Expand** below the message to read all of it and **Collapse** to fold it again. A message you expanded stays open until the page reloads. DSH draws the main conversation and doesn't fold messages there.

## Find a Topic or its original quote

Click the title to switch Topics or the back arrow to see the list. Both search titles and the beginning of each Topic's first submitted quote, not full transcripts. If a Topic seems missing, check the source conversation and the **Archived** filter.

The header shows details such as start time, turns, duration and token usage. Duration measures time from creation to the last activity, not model compute time. A **From … ↗** link takes you back to the quoted message in the main conversation.

## Read documents and watch the Blackboard on the full page

Choose **Citer** in the left navigation and the whole window becomes Citer's page. It shows the same Topics, documents and boards as the sidebar, only larger.

- **Home**: ask at the top, or drop a PDF there. The line below the field names the conversation your question belongs to; click it to pick another or **Beside no conversation**. The Library below shows how far you read each document. Under it are the Topics of all conversations, with a search. **My profile** is at the top right.
- **Topic**: the document, Blackboard or code on the left, the conversation on the right. Opening a document returns to the Topic that read it last. The first time, Citer creates a Topic named after it, without calling a model.
- **Page, Marks or Code**: switch above the document. The numbers say how many there are. Key point cards stand beside the page; in a narrow window they open when you select a mark.
- **Next steps**: suggestions above the message box. The first is the page you see, such as “Explain page 3”. After an answer about it, it becomes “Go on with page 4”. Selecting one only fills the box, so you can edit it before sending.
- **One place, lit everywhere**: point at a page link in an answer and its mark and card light up. Point at a card and the link lights up.

The model knows which document is open beside the conversation and at which page, so you can simply ask “explain this page”.

The icon at the top right of the conversation folds it away and leaves the document or Blackboard alone. A dot shows that a new answer has arrived. **Back to chat** returns to where you were. Next time Citer opens where you left it.

## Translate the model's thinking in a Topic

With DSH's plugin **Machine translation of reasoning** enabled, the thinking you expand in a Topic is translated as in the main conversation. Choose the service and the language on that plugin's page.

The translation is kept in the Topic, so it shows at once after you fold it, reload the page or reopen the Topic, without another request. If a translation fails, you see the original text and can try again.

## Read a Topic's answers aloud

With DSH's **Read Aloud** bundle enabled and a DeepSeek sign-in or API key, every answer in a Topic has the read-aloud button too. Voice, pacing and notices are those of the main conversation, and it is billed per character in the same way. Click it again to stop.

One voice speaks in a window at a time. Starting a reading stops another reading or a voice audition and pauses a lecture that is being narrated. Playing the lecture again stops the reading.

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

Open **Settings → Citer → Entry points**. Separate switches control **Ask Citer**, **Teach me**, replies, file changes, conversation header, session panel and file actions. All are on by default.

Expand **Selection actions**. Edit **Explain**, **Give an example** or **Check it**, or choose **Add action**. For example, name an action “Counterexample” and give it the prompt “Show the smallest example where this claim fails.”

- **Draft** puts the quote and prompt in the Topic composer. You can add context or remove the quote before sending.
- **Send** submits the selection and prompt as soon as you choose the action. Setting **Explain** to **Send** also affects the button below replies.

A busy Topic or unavailable model can prevent a direct send. If the connection drops and you're unsure what went through, check the Topic first. Citer doesn't resend automatically because a duplicate could cost you twice.

## Choose a model and permissions

Choose **Settings → Citer → Topics → Default model** to pick a model for new Topics only. By default, Citer uses the main conversation's model. If the source has no selection, Citer uses the DSH default.

**Model recommendation (December 2026):** For lectures and papers, try DeepSeek Flash as Citer's default model. In our comparison, Flash gave clearer explanations and answered faster than DeepSeek V4 Pro. For the same PDF page, Flash received the page image, while V4 Pro received only text.

To make board lectures start a little sooner, choose **Low** in **Settings → Citer → Topics → Reasoning effort of new Topics**. In the same 6 lessons with DeepSeek Flash, Low thought about a third less than High before the first beat. Most lessons needed 40–50 % less, but one needed more. Boards at Low are sometimes plainer. The default is **Same as conversation**, or **Model's default** with a default model chosen. The setting affects only Topics created from now on, never the main conversation, and each Topic's composer can change it. The efforts have the same names as in the composer. If a conversation's model does not offer the chosen effort, its new Topics follow the conversation. For a chosen default model, only the efforts it really has are listed; when it has neither Low nor High, the setting cannot be chosen.

If you see **Choose a model**, open the Topic and select an available model in the composer. Citer doesn't silently replace an unavailable model.

A Topic is an ordinary DSH conversation plus Citer. It uses the preset of its source conversation, with the same tools, skills, `AGENTS.md` and `CLAUDE.md`. You can ask it to run the tests, read `git log`, start subagents, work toward a goal, or “ask me three questions tomorrow at eight”. Only the permissions you give in DSH decide what it may do. Citer adds no limits of its own.

A new Topic takes the permission of its source conversation: where the main conversation may change files, so may the Topic. Change that in the composer. To let new Topics only read and look things up, enable **Settings → Citer → Topics → Start new Topics read-only**.

Because it carries the same context as an ordinary conversation, the first request of a Topic is slightly larger than one there. After that, most of it comes from the cache.

## Control codebase change reports

Suppose you discussed autosave in a Topic and then changed the save logic. When you ask “Could this fix still fail?” in the same Topic, Citer tells the model which files changed.

Open **Settings → Citer → Topics → Codebase changes** or use the Topic menu. Both controls change the same setting for all Topics.

| Mode | What the model provider receives when you send a message |
| --- | --- |
| Off | No workspace check or change report. |
| Files (default) | A file list without code. The model can still request diffs for listed files by name. |
| Diffs | The list plus excerpts of code before and after changes. This uses more tokens. The model can read the rest with a tool. |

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

To turn a discussion into a task of its own, choose **Branch into a new conversation** below a reply. It opens an ordinary DSH conversation with the history up to that reply, in the model and permission of the Topic. The Topic itself stays as it is. Page links open a document only inside Citer; in the branched conversation they lead nowhere.

## Follow each step in a Topic

When the model reads a document, looks back at the main conversation or marks key points, each step appears as one plain line, such as **Read pages 1–4 · Show**, **Searched the text for “energy”: 2 found · Show**, **Marked 4 key points on page 2 · See the marks** or **Looked back at the main conversation near message 12 · Go there**.

Choose **Show**, **See the marks**, **See the pairs**, **Open** or **Go there** at the end of the line to reach that place. The Reader turns to the page and highlights the passage; a look back at the main conversation jumps to that message.

A step that failed says why, for example that a file isn't there or a page has no text. To see what the model actually sent and received, expand the line for the raw input and output.

## See pictures in a Topic

Ask for a picture directly, such as “Show me the loss curve in the results folder.” The model puts it in the reply with its full path on the DSH host, and the picture shows inline. Pictures outside the working folder show too.

If the reply contains only a path and no picture, ask the model to show the picture in its reply.

To show the model a picture or a file, drag it into the window. Drop it on the Topic's side to add it to that Topic, or anywhere else to add it to the main conversation. You can also click a message box and paste. If the model reads only text, DSH asks you to choose one that accepts images.

## Follow a Blackboard lecture and ask about a step

When a passage makes no sense, select it and choose **Teach me**. **One click sends it at once and uses tokens.** Citer sends the selection with “Teach me this passage on the blackboard, then quiz me with one question.” to the Topic. The model prepares first, usually for one to three minutes, and a line above the composer says so; then the Blackboard opens by itself. With **How often to ask me questions** set to **Never**, the quiz is left out. The button is in the main conversation, in Topics and in the Reader.

While the Topic is answering or its model is unavailable, nothing is sent. The request goes into the composer instead, for you to send.

Ask in a Topic: “Draw two timelines on the Blackboard. Show each read and write in order.” Each stretch of narration and its drawing actions form a beat. Playback can start as the model produces beats.

**Settings → Citer → Blackboard → Open the blackboard** defaults to **Beside the Topic**. If the sidebar is too narrow, the board opens in a floating window. Choose **Floating window** to open it that way every time.

Click a narrow docked canvas to enlarge it. Choose **Class mode** for a full-screen view and **Leave class mode** to return. Drag a corner of the floating window to resize it. Make it taller and choose a step in the **Lecture outline** to jump there.

When a later question brings another lecture, the Blackboard starts at the first step of the new one and doesn't repeat what came before. Earlier lectures stay on the timeline, so you can drag back to them.

- Drag the timeline or choose **Previous step** and **Next step**. With the Blackboard focused, press Space to toggle playback or the left and right arrow keys to move between beats.
- **Ask about this moment** pauses playback. Check the beat, time, narration and visible board summary in the draft, then add your question.
- Under **Settings → Citer → Blackboard**, adjust automatic opening, captions, speed and motion. **Reduced** keeps the sequence but uses fades and cuts instead of continuous movement.

After closing the Blackboard, reopen it from the Topic header or list. The board button appears only for Topics with a lecture. In the same window, the lecture reopens paused where you left it. After a page reload it waits at the start of the latest lecture; press the play button in the middle of the board to watch it again. To replay one particular explanation, choose **Play on the board** on its card.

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

Choose an option or enter text and choose **Answer**. The lecture continues immediately. The feedback and its explanation stay below the board, longer when there is more to read. Stuck? Choose **Hint**: a hint shows only when you ask for it and does not count as an answer. Choose **Continue** to skip. Hovering over the card or moving keyboard focus into it pauses the countdown.

Unanswered questions advance after 30 seconds by default. A simple **Continue when ready** pause lasts 10 seconds. Set **Settings → Citer → Blackboard → Continue after a question** to 15, 30 or 60 seconds. **Wait for me** turns off both countdowns.

Answering doesn't call the model. Citer saves your answer on the host and sends it with your next message in **that same Topic**. Delete it under **My profile → Pending answers** to cancel. Skips and timeouts don't record an answer.

## Walk through a code change

Suppose the assistant fixed autosave. Which line stops a late response from overwriting your draft? Could a retry still overwrite it?

Find the reply in the main conversation. When DSH recorded file changes, **Explain these changes** appears below the file list. **For small changes, clicking it immediately starts a new Topic and sends code to the model, using tokens.** Choose **Select files** first to check the scope and model.

1. Check the files, line counts and model. The picker opens automatically for 12 or more files or 800 or more lines added and deleted combined. Generated files start unchecked; you can select them.
2. Select the changes to explain and choose **Start lecture**. Each lecture can include up to 40 files and 1,500 changed lines, and the footer shows the lines selected, such as **171 of 1,500 changed lines**. When more changed, Citer ticks the files that fit in list order, and you can swap them. Over the limit, **Start lecture** is disabled and the panel says why. Citer tells the model which changes don't fit, and the model can read them in the files.
3. The model receives selected code changes and excerpts from that turn. The list shows only names and line counts for unchecked files and files that can't be explained. To find affected callers, the model reads other files as needed. **Unchecking a file isn't an access restriction.**

Changes outside the working folder can be explained too. The picker says **All in …**.

Each file that can't be explained shows why, such as **Line 24 looks like a key**, **Credentials file**, **Binary file**, **Too large**, **Link to elsewhere**, **Not a regular file** or **File is gone**. The footer sums them up, such as **Left out: 2 with keys, 1 binary.** If no file can be explained, the panel suggests starting a Topic and asking in your own words.

When the turn changed Markdown or other documents, the model explains what the text now says, not the markup line by line.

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

**The main agent’s memory needs no switch.** A memory plugin such as [Recollect](https://github.com/kirkchinese/DSH-Recollect) works in a Topic as in any conversation and is controlled by its own settings.

## Connect an Obsidian vault

1. Find **Obsidian vault** under **Settings → Citer → Profile**. No vault is connected by default.
2. Choose a detected vault or enter the absolute path of its folder on the DSH host. Choose **Save**.
3. Try “Check my notes first, explain sampling frequency and link to the note.” You can follow the link if your local Obsidian app can access that path.

When a question touches something you may have studied or written down, the model looks in your notes first. It changes a note only when you ask, and DSH's permissions decide whether it may. Citer doesn't copy or index the whole vault. **The model provider receives the vault path and excerpts the model reads.** Connect only a vault you're willing to share with that provider.

Choose **Disconnect** in the same settings when you're done. Excerpts already sent remain in the Topic history.

## Save to Obsidian

**Saving makes no model call and uses no tokens.** Connect a vault under **Settings → Citer → Profile**, then enable **Save to Obsidian**. It's off by default. **Notes folder in vault** defaults to `Citer`; you can change it.

1. Choose **Save to Obsidian** in the Topic menu or on the card at the end of a lecture.
2. Choose **Open in Obsidian** after saving. The note is a Markdown file. Board images go in the `attachments` subfolder beside it.
3. To keep a newer version, choose **Save another copy**. Citer creates files without overwriting existing notes.

Each scene includes the board, narration, code locations, questions and recorded answers where available. Your conversation follows, without tool calls or reasoning. Topics without a board save just the conversation. The note flags missing images or omitted text.

## Open and annotate a document

Open **Library** from the Topic list or an open Topic's menu. Choose **Import** and select a PDF, Markdown document or text file. Importing copies the file to the DSH host. Later edits to the original won't change this copy.

For a workspace file, choose **Read with Citer** in the file menu or preview header. Previewing alone doesn't add it to the Library. Citer saves a copy when you ask, quote, annotate, start marking key points, select passages for comparison or when the model opens it in a Topic. You can also choose **Save copy**. If the Library already holds the same content, the preview opens that copy, with its marks and reading position.

PDFs can have up to 5,000 pages and be up to 128 MiB. If a PDF won't open, check the Reader's message for encryption, copying restrictions or damage.

Use **Contents** and **Find** to navigate. In PDFs, jump by page number or label, fit the width, zoom and rotate. In narrow windows, look under **⋯** for zoom, search, annotations, area selection and contents. Search may miss text during indexing or on pages without a text layer.

Select a passage and choose **Highlight**. To add your thoughts, choose **Note**, enter text and choose **Save note**. Open **Annotations** to revisit or delete a mark. The Library saves your reading position.

## Ask a Topic to find and open a document

Tell the Topic which document you want, such as “Find that survey, open it and walk me through it.” Mention the folder or file name if you know it, so the search hits the right file.

The model looks for PDFs, Markdown and text files in this order: document paths named in the main conversation, the Library, the Topic's working folder, then other folders where the main conversation changed files. It searches by file name only and skips hidden folders and DSH's own folder. If there are too many files to check, it says that it searched only part of them.

- One clear match: it opens at once. If a file has several versions, such as `_v1` and `_v2`, the newest one opens.
- Several close matches: it lists their titles, paths and page counts and asks which one you mean.
- Nothing found: it names the places it searched. Give it the full path then.

Once a document opens, the Topic shows steps such as **Opened “…”, 16 pages** and **Read pages 1–4**, and the document opens beside the Topic. If the sidebar is too narrow, the document floats to the left of the Topic without covering the conversation. When both the board and a document float, the later one sits below the earlier one's title bar so you can drag either.

Page numbers in the reply, such as “page 3”, are links. Click one to turn the Reader to that page with the passage highlighted. A link to a whole page only turns to it. You can also say “Go to page 5.”

The document opens by itself only while you are looking at that Topic. After you close it, the same document won't reopen by itself for ten minutes, and replaying earlier messages never opens it. Choose **Open** on that step or the document button in the Topic header at any time. Turning off **Settings → Citer → Blackboard → Open the board and documents by themselves** also stops documents from opening by themselves.

The model can read the whole of any document quoted, asked about or opened in this Topic, not just one page. Your question decides how much it reads.

Files the model opens go into the Library, with identical content stored once. Open the file later from any conversation to see all its marks.

## Keep a document and its Topic together

The Reader header has a button with the Topic's name. Choose it to go back to that conversation. Use the arrow beside it to pick another Topic of this source conversation or **New Topic**. In a narrow Reader, the button shows only an icon; hover over it to see the Topic's name.

**Ask Citer**, **Teach me**, **Quote**, **Ask about this** on a card, key points and code comparisons started from the Reader all go to that Topic.

A document opened from a Topic belongs to that Topic. When you open a document from the Library or a file preview, the button names the Topic most recently used to ask about, open or mark that document. If there is none, the button says **New Topic**, and the next question or run creates a Topic named after the document.

The Topic header has a button for its document in turn. Choose it to open the document beside the Topic.

## Ask about or quote a document

Select text in the Reader, or choose **Select area** and drag a rectangle on a PDF. Check the excerpt or image preview. Review Markdown excerpts for source text such as link destinations before sending.

The draft goes to the Topic named in the Reader header. To change it, use **Send draft to** in the selection menu; it lists the same Topics as the header.

**Teach me** sends the selected text or area to that Topic at once for a Blackboard lecture. **Quote** and **Ask Citer** both prepare a draft, and sending shares only your words and the selected content. After that the model may read other parts of the document to answer well.

Diagrams and scans need a model that accepts images. The area you select goes to the model as a picture with your question. Keep the Reader visible if the model needs another view of the page so it can be rendered.

Page numbers in a reply are links back to the source. Citations not written into the text appear as buttons below the reply. The highlighted evidence may be longer than your original selection. A link to a place this conversation never cited only shows **This place is not among the cited passages of this conversation.**

## Find the key points in a paper

Suppose you want to know what an experiment measured and when its conclusions apply. Start with the pages covering the experiment and results, not the whole paper.

The simplest way is to say it in the Topic: “Mark the key points of the first three pages.” If the document isn't open yet, the model finds and opens it first. You can also use the Reader:

1. In the PDF Reader, choose **Key points**. If there are already marks, use **⋯ → Mark another part…** instead. Choose **This page**, **This section**, **Pages** or **Whole document**, up to 40 pages per run. Without a usable outline, start with the current page.
2. The panel names the Topic it will use, such as **In “Survey notes”**. Choose **Use a new Topic** to start fresh. Then check the pages, the model and the pages without text. **Choosing Start calls the model**, and the Topic shows a message such as “Mark what matters on pages 1–2 of “…”.”
3. Marks appear on the original pages as they are read. Select a mark to expand its numbered card, or a card to return to the passage. Press `J` for the next mark and `K` for the previous one.

While a run works, the Reader header shows the page being read, the pages done, the results and the tokens used, next to **Stop** and **Open conversation**. Choosing the button again shows the running job instead of starting another. While the Topic is answering, a run can't start, and the panel says to wait until it is done.

The token number shown while a run works is what has really been used, the same number DSH shows in the conversation. Citer makes no estimate and never stops a run by itself.

Blue marks methods and definitions; orange marks questions, reasons and pitfalls. Green indicates details or examples, magenta results or theorems, and grey limits or terms. Each card also names its category. Numbers link cards to passages, not importance.

In our sample, the quotes and locations Citer accepted matched the page. **About one in ten explanations by Flash was imprecise**, for example mistaking correlation for causation or omitting a condition.

Compare important numbers and claims with the original page. When you see **Check the numbers against the page**, verify signs, decimal points and formulas. PDF text can disagree with the image. If no page has usable text, select an area to ask about the scan.

| Card action | Result |
| --- | --- |
| Ask about this | Quotes the passage in the Topic named in the Reader header. Add your own question. |
| Save to my notes | Adds the card to this document's **Annotations**, not Obsidian. |
| Explain on the board | Puts the passage and a request for a lecture in that Topic's draft for you to send. |

**Stop** keeps marks already made. If nothing on these pages needed a mark, choose **Try other pages**.

## Compare a paper with code

The paper specifies a sample standard deviation. Does the implementation divide by `n` or `n − 1`? Open the PDF from a conversation with a local working folder and choose **Compare code**. You can also say in the Topic: “Compare the formula on page 4 with the code.”

1. Choose **Start comparing** to open the panel, then select a section or page range. Alternatively, select text and choose **Compare code** from the selection actions. You can pick up to 12 passages.
2. Select the folder containing the implementation. If the document lies in another repository, choose between **Working folder of this conversation** and **Repository of the document**. **This is a starting point, not an access boundary.** When the code lies elsewhere, the model can look there too.
3. Check the Topic, range and model, then choose **Start comparing**. Each run covers up to 40 pages.

When neither folder holds code, the Reader doesn't show **Compare code**. If the code lies elsewhere, name its folder in the Topic.

Matching colors connect the passage to code. Choose **Open** to see the workspace file. Citer checks the passage location, file and line numbers. The model judges whether they match.

| Verdict | Meaning |
| --- | --- |
| Same | The implementation follows this passage. |
| Written differently | The model thinks the two forms do the same thing. |
| Differs | The model sees a discrepancy. Compare the conditions and parameters on the indicated lines. |
| Not found | The card first says which case it is: the passage isn't code at all, code is expected but isn't in this folder, or the model searched and is unsure. Expand the list of files to check coverage before concluding that the project lacks an implementation. |
| Not in the paper | The implementation adds a step the selected text doesn't describe. |

When most passages have no match, read what the model says about the folder: whether it looks like the code of this paper at all. If you picked the wrong one, choose **Try another folder**.

![A sentence about 168-minute windows in the paper, next to lines 8 to 12 of sampling.py that implement it](../assets/docs/paper-code.en.webp)

Paper shown: Kross et al. (2013), [*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841), PLOS ONE, CC BY.

## Manage several runs of marks and comparisons

You can mark the same document several times, and the marks may come from different Topics or even different main conversations. Each page shows the newest run that covers it, numbered in reading order.

Open **⋯ → Mark another part…**. Under **Saved marks**, each run lists its pages, count, date and origin, such as **From “Survey notes”**. **Saved comparisons** in the Compare code panel works the same way.

| State | Meaning |
| --- | --- |
| Showing | The run is on the page. |
| Covered by newer runs | A newer run covers these pages, so this one is out of view. |
| Hidden | You hid this run. |
| Shown alone | Only this run is on the page. |

| Button | Result |
| --- | --- |
| Hide, Show | Put the run away or bring it back. Hiding it reveals an older run it covered. |
| Only this, Show all | Show just this run, or every run again. |
| Chat | Open the Topic that made the run. If it came from another main conversation, Citer switches to that conversation first. |
| Delete | Delete this run. |

**Page** and **Marks** turn all runs off and on at once. If every run is hidden, **Marks** brings them all back. A run you just started always shows.

Check the pages and count before deleting. **Deleting marks doesn't delete the conversation**, and the document and code stay unchanged.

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

Open a Topic's menu in the list. Renaming prevents automatic titles from replacing your choice. Archiving moves the Topic to **Archived**, where **Restore** brings it back. On the home of the full page, right-click a Topic for this menu; **Archived** is beside the search field. A Topic beside no conversation can be found again only there.

**Deleting a Topic is permanent.** Citer removes that Topic's log, assets and pending answers and keeps a deletion record. The source conversation, other Topics, shared subject notes, Library and DSH-managed caches are unaffected. DSH stores the subagents a Topic used, so their logs stay with DSH.

The marks and comparisons that Topic made on documents go with it; the documents stay in the Library.

Deleting a Library copy removes its annotations. Topics that cited it keep their excerpts and stored image selections, but citations can no longer reopen the deleted copy.

## Cost

The plugin is free; your model provider bills the model. The model runs only when you act: sending a message, choosing **Teach me** or **Explain these changes**, choosing **Start** in the panel of **Key points** or **Compare code**, or using a selection action that is set to send directly. Goals and scheduled tasks in a Topic run at the times you set.

Measured usage:

| Action | Model | Usage |
| --- | --- | --- |
| A lesson: your question, a few boards, a test question | DeepSeek Flash | 100,000 to 350,000 tokens, 90 % of the input from the cache. At the [API prices of January 2027](https://api-docs.deepseek.com/quick_start/pricing), about 2 US cents off-peak and 4 cents at peak hours. |
| A walkthrough of a change: 4 files, 49 lines added, 1 deleted | DeepSeek-V4.1-Flash | About 250,000 tokens, 90 % from the cache, material ready after 36 seconds. |
| Key points on 4 pages of a paper | DeepSeek-V4-Pro | About 186,000 tokens in 3 minutes 18 seconds. |

Narration is billed per character, about 0.13 yuan for a lesson at list price. Suggested follow-ups add a few tokens. Both are off by default. Saving to Obsidian and the marks of Teacher mode call no model.

## Understand data and permissions

Citer stores Topic logs, your learning profile and the Library under `$DSH_HOME/citeciter/v1/` on the DSH host. With remote DSH, that data lives on the remote host. See the [storage layout](architecture.md#storage).

The DSH composer saves the full draft. For Topics without sent messages, Citer stores only a draft status flag in the browser. Preview text stays in the current window's memory. After a reload, reopen the Topic to see the draft.

Topics stay out of the ordinary session list and search results. The host can see a Topic while its tab or Blackboard is open, or while a turn is running. It may appear in `@` suggestions or session tools.

After you return to the list or switch Topics, the previous Topic stays loaded for one more minute by default. A short loss of the connection or switching right back then needs no reload. A separate tab, open Blackboard, second-screen session, running answer, subagent or background job keeps it loaded. **Settings → Citer → More → Advanced** changes that time; 0 unloads at once. Unloading doesn't erase the conversation.

Citer excludes Topics and their subagents from DSH session-log uploads and session telemetry. That doesn't make a conversation offline. When you send a question, the model service still receives the question, quotes, relevant history and tool results.

A conversation branched from a Topic is an ordinary DSH conversation, no longer a Topic. DSH's own settings decide its session-log upload and telemetry.

**For sensitive repositories, [turn off codebase change reports](#control-codebase-change-reports) before sending.** Citer keeps comparison snapshots on the host when enabled. Even in **Files** mode, the model can request diffs.

Files with detected passwords, keys or tokens appear by name only. Detection can miss secrets, and filenames can be sensitive too.

**A Topic can read as much as the main conversation.** DSH's permissions restrict changing files, not reading them, also in read-only mode. Keep that in mind when a Topic reads documents from outside: a document may contain text that tells the model to do something else.

Turning off codebase change reports doesn't block these tasks when you start them explicitly.

| Task | What the model can receive or read | What Citer keeps with the Topic |
| --- | --- | --- |
| Code lecture, in a new Topic | Selected code changes, turn excerpts and file list. As needed, it reads the source conversation and other code. | Saved changes and related files. Citer may keep whole files when verified, otherwise only changed sections. |
| Key points, in the current Topic | Text of the chosen pages, plus page images when supported. | Marks, locations and cards. |
| Compare code, in the current Topic | The chosen pages and the code it finds. Files that look like keys and `.env` files are never shown in a comparison. | Passage locations, code lines and verdicts. |

The profile stores points, dates and supporting evidence. Relevant entries accompany your question to the model. Deleting a Topic leaves exported notes and images in your Obsidian vault.
