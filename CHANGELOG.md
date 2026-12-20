# Changelog

All notable changes to CiteCiter. Detailed notes for each published version are on [GitHub Releases](https://github.com/kirkchinese/CiteCiter/releases). Versions are listed with the DSH host line they target.

## Unreleased

- Long Topics open at the latest 60 visible messages. Load earlier messages without losing your place, or expand the entire conversation.
- Live Topics can send only the changed suffix after a log append. The panel, launcher and blackboard share a single refresh lifecycle across navigation and browser visibility changes.
- Opening a Topic and listing its siblings no longer reread every other source's Topic metadata.
- Refreshes reuse unchanged history and board data. Typing and streaming reuse earlier transcript rows, and scrolling no longer scans the entire conversation for its reading position.
- Hidden browser tabs suspend Topic refreshes. The queue follows history changes and pending submissions, and background board capture waits for work instead of repeatedly asking for an empty list.
- Turn-start workspace snapshots skip duplicate diffs and tree walks when the working tree is unchanged.
- Revising learning cards appends to the existing draft instead of replacing it. A late archive response no longer clears a newly selected Topic.

## 0.9.0-beta.17 — 2026-12-15

Targets DSH `>=0.3.0-alpha.1 <0.3.1-0`. On DSH `>=0.2.0-rc.2 <0.2.3-0`, stay on `0.9.0-beta.14`.

- Opening a saved Topic with a citation and numbered lists no longer traps Chromium in continuous layout. Short sidebar tabs still hide the citation and usage bars to leave room for the conversation and composer.

## 0.9.0-beta.16 — 2026-12-14

Targets DSH `>=0.3.0-alpha.1 <0.3.1-0`. On DSH `>=0.2.0-rc.2 <0.2.3-0`, stay on `0.9.0-beta.14`.

- Reloading DSH no longer opens Citer from a remembered Topic or a saved sidebar tab. Opening Citer or the blackboard still restores the last Topic when enabled, without opening the other surface.
- Repeatedly switching between the panel and blackboard no longer duplicates polling. Unchanged replies and animation frames no longer rerender earlier answers or board content, and notes mode stops timeline playback.

## 0.9.0-beta.15 — 2026-12-14

Targets DSH `>=0.3.0-alpha.1 <0.3.1-0`. On DSH `>=0.2.0-rc.2 <0.2.3-0`, stay on `0.9.0-beta.14`.

- Topics use DSH 0.3.0's persisted session data, model routing and question state. Community session projections can follow a Topic without writing to the source conversation. Existing Topic logs and drafts stay in place.
- Start a Topic, open documents or resume recent reading from the Citer home page. Search by words from the title and quote together, navigate results with the keyboard and dismiss the list by leaving it.
- Source and excerpt labels are distinct, example questions fill a draft only, and preset actions that send immediately are marked ↗. A blank conversation now explains how to get started instead of leaving a stale error.
- Quoting a document uses the configured new-Topic model. If the source has no model yet, Ask and Quote retain the selection for retry without leaving an empty error panel behind.
- Citer respects text composition, other editors and handled shortcuts, and no longer reclaims focus after switching conversations. Workspace checks now recognize non-Git folders regardless of the system language.

## 0.9.0-beta.14 — 2026-12-08

Targets DSH `>=0.2.0-rc.2 <0.2.3-0`.

- DSH 0.2.3 prereleases now refuse to load Citer instead of loading it and failing. From `0.2.3-alpha.3`, DSH changed APIs Citer uses (`0.2.3-alpha.4` also moved the session store Citer builds its Topics on), and releases from `0.9.0-beta.9` to `0.9.0-beta.13`, which declared no upper DSH bound, load there but do not work. This release declares support up to the DSH `0.2.2` line only; a release adapted to `0.2.3` is in progress. Nothing else changes, and Topics, drafts and settings are kept as they are.

## 0.9.0-beta.13 — 2026-11-26

Targets DSH `>=0.2.0-rc.2`, verified on `0.2.2-rc.5` and `0.2.3-alpha.2`.

- Citer works on DSH 0.2.3 alphas. DSH 0.2.3 moved its per-conversation status table out of `uiSession` into a service of its own, and Citer's browser side stopped at that read without any message: Citer loaded but showed no pet, toolbar or panel. Citer now reads the table in both forms, and if its browser side ever fails to start it says so in the browser console. It also no longer imports a DSH type path that 0.2.3 removed.

## 0.9.0-beta.12 — 2026-11-20

Targets DSH `>=0.2.0-rc.2`, verified on `0.2.2-rc.5` (with dsh-codex-connect `0.2.0-alpha.16`) and `0.2.2-rc.3`.

- Citer no longer holds up DSH startup. To find which conversations have Topics it asked DSH to locate every Session's log, and DSH searches every project directory for each one: with about 7,000 Sessions in 1,300 projects DSH sat at "Loading plugins" for over half an hour. Citer now lists the Session store once and checks only the conversations that carry Citer data (well under a second at that size), DSH no longer waits for Citer before opening its window, and a conversation whose Citer data cannot be read is skipped with a warning instead of stopping Citer.
- Reading a source that contains emoji or other characters outside the Basic Multilingual Plane no longer breaks a Topic. Compact source transcripts cut long payloads by UTF-16 code units, and a cut between the two halves of such a character left a lone surrogate that the model API rejected with `400 lone leading surrogate`, failing every later turn of that Topic. Cuts now fall on character boundaries everywhere Citer shortens text for the model or the interface, and transcript pages, document reads and teacher-mode notes replace any lone surrogate already in the source. A Topic that already failed this way keeps failing, because its history is replayed as logged; start a new Topic.
- The desktop pet can be hidden: click the × above her head while she stands, or turn off "Show the desktop pet" in Settings → Citer → Panel. Teacher mode notes still appear in her place.

## 0.9.0-beta.11 — 2026-11-17

Targets DSH `>=0.2.0-rc.2`, verified with dsh-codex-connect `0.2.0-alpha.15` on `0.2.1-rc.5` and `0.2.2-rc.3`.

- Topics work again alongside dsh-codex-connect `0.2.0-alpha.15` on DSH `0.2.2-rc.2` and later, where every Topic turn failed with `TASK_LIVE_ROOT_REQUIRED`. Codex Connect checks before each model request that a live Agent's Session is the one DSH's session store holds; while a Topic Agent prepares its request, DSH's store now answers for that Topic. Topics still stay out of DSH's session list, title service and session-log upload.

## 0.9.0-beta.10 — 2026-11-17

Targets DSH `>=0.2.0-rc.2`, verified on `0.2.1-rc.5` and `0.2.2-rc.3`.

- Builds against DSH `0.2.2-rc.2` and `0.2.2-rc.3`, which dropped two Agent registry methods and added paged history to the session face. Citer forwards registry methods by name and supplies the new face members, so one release still runs on `0.2.0` through `0.2.2-rc.3`.
- Blackboards take fewer correction rounds: the model plans a board before drawing and stops after two fixes for readability or correctness, which cuts the tokens a board costs.
- Panel notices such as "stop requested" and "Topic deleted" fade after a few seconds instead of staying over later Topics.
- The selection toolbar stays next to the selection when the page is scaled with CSS zoom, and reference chips use the interface language's punctuation in their accessible names.

## 0.9.0-beta.9 — 2026-11-08

Targets DSH `>=0.2.0-rc.2`: the official Desktop `0.2.0-rc.2` and every later release.

- The declared DSH range has no upper bound, so new DSH releases no longer refuse to load Citer. A daily compatibility check against DSH's newest releases catches API changes that need a fix.
- The README is redesigned: Chinese with English glosses, the two current demo videos, and new screenshots of the toolbar, a Topic with its blackboard, and teacher mode in each language. The npm page shows the English edition.

## 0.9.0-beta.8 — 2026-11-08

Targets DSH `>=0.2.0-rc.2 <0.2.3-0`: the official Desktop `0.2.0-rc.2` and every `0.2.1` and `0.2.2` alpha, release candidate and final release.

### Host support

- Support the DSH `0.2.2` line (`0.2.2-alpha` and `0.2.2-rc.1`); the declared range is `>=0.2.0-rc.2 <0.2.3-0`. Event and projection data that `0.2.2` declares in other packages is read field by field, so one release runs on `0.2.0`, `0.2.1` and `0.2.2`.

### Topics

- Topics no longer receive DSH's runtime-context snapshot on every step. Topic Agents now receive their own Session events, so DSH sends the snapshot only when it changes, and Topics keep only its working directory. DSH's skill catalog is not sent to Topics. Both cut the tokens and context each turn spends.
- All context rows are listed by default; the Topic menu can narrow them to context notices.
- Model retries show as DSH's own retry rows, with the attempt, limit, countdown and failure reason, and a failed turn shows DSH's failure row with its code.
- A new Topic whose source has no events yet tells the model the source is empty so far, instead of a bare "none".
- A model that cannot be reached for now (network, timeout) no longer marks a Topic as needing another model; Topics marked that way by earlier versions recover once their model resolves.
- The header is shorter, a document citation's source shares the quote line, and consecutive process rows sit together like DSH's.

### Selection and reading

- Text selected in a command card's command or a tool call's arguments offers the toolbar; Topics receive it as the tool call's input, and Quote marks it as tool text.
- The Citer Reading view covers files opened by an absolute path, many more text formats (web, data, configuration, more languages and ROS files), and Markdown selections whose ends fall in rendered math, tables or code blocks.

### Teacher mode

- New, off by default. After each completed turn of the main conversation on screen, a check with its own model (or the Citer model, then the source's) looks for one point worth learning. A found point appears beside the pet or at the top of Citer; Explain opens a Topic that teaches it from that turn with the blackboard. Each turn is checked once.

## 0.9.0-beta.7 — 2026-11-01

Targets DSH `>=0.2.0-rc.2 <0.2.2-0`: the official Desktop `0.2.0-rc.2` and every `0.2.1` alpha, release candidate and final release.

### Host support

- Support DSH `0.2.1-rc.4` and `0.2.1-rc.5`.
- Declare DSH support as one range, `>=0.2.0-rc.2 <0.2.2-0`, instead of a list of exact versions. DSH refused Citer on every new release until a new Citer listed it; later release candidates and the final release of `0.2.1` now load without a Citer update. The `0.2.2` prereleases change APIs Citer uses and stay excluded.
- A daily check builds and tests Citer against DSH's newest `latest`, `next` and `alpha` releases and opens an issue when a supported version breaks.

### Fixes

- A short Citer tab, such as the window it gets when dragged out of the sidebar, hides the quote and usage bars so the composer and its send button stay inside.

## 0.9.0-beta.6 — 2026-10-25

Targets DSH `0.2.0-rc.2` (including the official Desktop), `0.2.1-alpha.1` through `0.2.1-alpha.5`, `0.2.1-rc.1`, `0.2.1-rc.2` and `0.2.1-rc.3`.

### Documents

- Documents open as tabs in DSH's right sidebar, or as a tab in Citer's own panel without the sidebar. Markdown is typeset with DSH's renderer, text and code show line numbers, and long documents render as you scroll instead of page by page.
- Asking about a document uses the same selection toolbar as the conversation; the reader's question box and floating overlay are gone. Selections in typeset Markdown resolve within their own paragraphs, so a repeated phrase is not mistaken for another occurrence.
- A Topic asked from a document shows the document and line under its quote, and "Open source" returns to that passage and highlights it. Quoted document excerpts name their line.
- The Topic list has a Documents page to search, import and delete documents; deleting closes the document's tabs and keeps the Topics about it. The empty state offers "Open document".
- Workspace files keep the "Citer Reading" view in DSH's file preview, now rendered like library documents.

## 0.9.0-beta.5 — 2026-10-25

Targets DSH `0.2.0-rc.2` (including the official Desktop), `0.2.1-alpha.1` through `0.2.1-alpha.5`, `0.2.1-rc.1`, `0.2.1-rc.2` and `0.2.1-rc.3`.

### Selection

- 引用 (Quote) in the main conversation inserts a native DSH reference chip into the main composer, after the existing text and attachments, with the caret after it. The main agent receives `<quote from="assistant|user|tool">` with the exact passage, and from DSH `0.2.1-rc.2` sent messages show it as a chip. The clipboard fallback is gone.
- The toolbar shows the first action, then 引用, then the next three actions. The built-in ask action is now 问 Citer (Ask Citer); built-in actions saved in English or by earlier versions show in the current language.

### Workspace

- Settings → Citer → Panel → "Don't use DSH's right sidebar" keeps Citer in its own panel, as in 0.9.0-beta.3; a Citer tab opened from the sidebar hands over to it.

## 0.9.0-beta.4 — 2026-10-25

Targets DSH `0.2.0-rc.2` (including the official Desktop), `0.2.1-alpha.1` through `0.2.1-alpha.5`, `0.2.1-rc.1`, `0.2.1-rc.2` and `0.2.1-rc.3`.

### Host support

- Support DSH `0.2.1-rc.3`.

### Workspace

- Citer is a tab in DSH's right sidebar, with an entry on the sidebar's guide page. It sits beside files, terminals and other plugins' tabs, and DSH splits, floats, fullscreens and closes it like them; the desktop pet, the shortcut and the toolbar open it. Hosts without the right sidebar keep Citer's own panel.
- The interface follows DSH's language setting, Chinese or English, through DSH's locale service, so language packs can add languages. Built-in actions change their names and prompts with the language one by one, also after you edit, add or reorder other actions; actions you edited or added stay as written.
- Each Topic shows its token usage, cache hit rate and context occupancy under the composer.
- DSH's plugin page shows Citer by name with its mascot and a description, and its page holds Citer's settings.

### Selection

- The toolbar starts with 引用 (Quote): a passage selected in the main conversation is added as a blockquote to the main conversation's own composer, so the next message to the main agent names the sentence it is about; in a Topic it goes to that Topic's composer. Nothing is sent. When the main composer holds reference chips that the host cannot keep while appending, the quote is copied to the clipboard instead.
- Your own messages in the main conversation can be selected for actions too.

### Topic context

- Every Topic's prompt names its source conversation, and Citer can read it without the source attachment being sent first, also in Topics that quote nothing.
- Without a model set for new Topics, a new Topic uses the model currently selected in the source conversation's composer, not the last one that ran.

### Topic transcript

- Citer's codebase notices and source excerpts, previously hidden, appear in the Topic like DSH's own context rows: the role (injected or recalled context), the producer and, for notices, a one-line summary, expanding to the exact text the model received. As in DSH's chat, ordinary context such as the runtime, time and skill catalog stays out of the transcript; 显示全部上下文 in the Topic menu lists it too.
- Citer's own context messages use DSH's context forms (`notice` with a summary for codebase changes, `recall` for source excerpts), so DSH and other plugins can present them. Topics written by earlier versions read as before.
- Tool calls use DSH's views: file reads with line numbers, edits as coloured diffs with line counts, commands as "运行命令" with their description, output and exit code, searches as grouped results, codebase diffs highlighted, and a finished question card as its questions and answers. `run_code` child calls appear inside their parent. Unknown tools keep the arguments and result view. The file a read or edit touched opens in DSH's right sidebar from the row.
- Failures and "已停止" markers stay in the history after later answers, as in DSH. A tool still without a result when its turn ends shows as interrupted instead of running forever. Images in an answer are shown.
- Learning-stage messages show the source and excerpt as reference chips instead of their serialized text.
- Selecting text in a Topic's own answers or tool output shows the Citer toolbar too; actions continue that Topic with the passage attached as an excerpt.

### Fixes

- Codebase change notices arrive at the start of every turn, not only the first one, on DSH `0.2.1-rc.3`.
- A model configured for new Topics that this DSH cannot serve (for example a provider set up only on another machine) no longer makes preset actions fail: the Topic is created with its references, the action waits in the composer and Citer asks for an available model. Nothing is sent automatically. Retrying an action uses the model setting as it is now, and the notice no longer blames the source model.
- Settings → 新 Topic 的模型 also applies to Topics created from the panel.
- Permanently deleting a Topic also deletes its codebase snapshots, which held copies of your files.
- Selecting part of a tool result in the conversation cites that part, not the whole raw output, and `run_code` child results can be cited.
- Board animations: with board animations off or reduced motion requested, the board stays on the final frame and cannot be played; the scrubber still shows single frames. The board keeps the proportions of the frames Citer inspects, so a checked frame matches what you see; narrow panels switch to the notes/canvas view; citation labels no longer show HTML entities; small SVGs in answers keep their size.
- Settings: reordering actions keeps the editor on the same action; an invalid shortcut is refused with an inline message instead of being saved. Cancelling a Topic rename returns focus to the title.

## 0.9.0-beta.3 — 2026-10-22

Targets DSH `0.2.0-rc.2` (including the official Desktop), `0.2.1-alpha.1` through `0.2.1-alpha.5`, `0.2.1-rc.1` and `0.2.1-rc.2`.

### Host support

- Support DSH `0.2.1-rc.1` and `0.2.1-rc.2` (npm `latest`, also the base of the community DSH NEXT shell) and the preview line `0.2.1-alpha.3` through `0.2.1-alpha.5`; their compatibility gates refuse 0.9.0-beta.2. Citer still supports the official Desktop `0.2.0-rc.2` and DSH `0.2.1-alpha.1` / `0.2.1-alpha.2`.
- The DSH peer `@deepseek-ai/dsh-util-values` is no longer required.

### Topic context

- Citer reads the source conversation as a Markdown transcript: user and assistant messages, tool calls and tool results, each marked with its source position. Long tool output and edit diffs are shortened by default, and Citer can re-read a single record in full. Edits appear as line diffs.
- Codebase change awareness: at the start of each turn Citer is told which files changed in the git working tree since its previous turn, uncommitted changes included, and can read line-level diffs with the new `workspace_changes` tool. Settings choose a file list (default), attached diffs, or off. Snapshots live in the Topic's own directory as separate git objects; the repository is never written.
- Board animations: the new `blackboard_animate` tool moves existing board elements along one timeline with verbs (appear, move, scale, rotate, highlight, reveal), keyframes, SVG paths or restricted math expressions, with narration beats. The board can be played, paused, scrubbed and stepped by beat; it rests on the final frame when board animations are off or the system asks for reduced motion. `blackboard_view` can render chosen moments of the timeline so Citer checks its own animation.
- An optional automatic source excerpt, off by default, adds the source's newest records at the start of each turn once the source attachment has been sent.

### Fixes

- The composer's model, reasoning and permission choices and the Topic menu use DSH's own menu, and Citer's buttons use DSH's icons (including its permission glyphs), so they look and behave like the host and follow host themes. This also centers the arrow on the model button, which used to sit below the text.
- When a preset action cannot be sent and moves into the composer, the panel says so once instead of repeating the composer's own notice. Notices above the composer (an unavailable model, draft errors, an unconfirmed send) use the host's small secondary text, and their recovery buttons look like links.
- When another plugin adds a message to a Topic with a source that DSH's session format no longer saves (no source, or the retired `{ kind: "plugin" }` form), Citer logs a warning naming that source, so the plugin that breaks the Topic's persistence can be identified.

## 0.9.0-beta.2 — 2026-10-15

Targets DSH `0.2.0-rc.2` (including the official Desktop), `0.2.1-alpha.1` and `0.2.1-alpha.2`.

### Selection and actions

- Selecting text in the conversation, a tool result or a document shows a toolbar with the first four actions; the rest and "ask in a new Topic" are under "⋯". The right-button wheel is optional and off by default, so the browser keeps its context menu unless the wheel is turned on in Settings.
- Preset actions (explain, find errors, translate, …) send at once as their own message with the selected source and excerpt, without touching an existing draft; the question action still opens the composer. A setting switches presets back to filling the composer. If the host refuses a direct send, for example because the model is unavailable, the action moves into the composer.
- Actions go to the open, unarchived Topic by default and create a Topic only when there is none or the user asks for a new one. Per-slot targets saved by earlier versions are ignored.
- New Topics keep the excerpt or question as their title until DSH's own first-prompt title provider summarizes them; a rename still pins the title. This adds the DSH peer `@deepseek-ai/dsh-session-title-first-prompt-llm`, which every supported host already includes.

### Interface

- The panel, menus, settings and dialogs use DSH's colors, type scale, radii, dividers and controls, and message text follows the DSH content font size. Decorative backgrounds, the byline above answers, internal status text and raw tool JSON are gone. The interface calls the plugin Citer.
- Tool rows show readable titles and summaries, such as "读取来源对话 · 12 条记录"; reference chips show the excerpt and the source conversation's title.
- The header shows a status only while answering or after an error. The Citer mark replaces the drag grip and the collapse button joins the header. Rename, archive, deletion, the document reader and the learning route are in the Topic menu; the learning-card tab appears once a Topic has cards.
- While Citer is closed, a desktop pet peeks over the window edge, stands up when the pointer comes near, opens Citer on click and can be dragged to either side; a dot marks a finished answer or a waiting question. It replaces the large round launcher and its Topic count. The floating reader button, which covered the host status bar in narrow windows, is removed; open the reader from the Topic menu.
- Settings are regrouped like DSH's own sections, with host switches and segmented controls.

## 0.9.0-beta.1 — 2026-10-10

Targets DSH `0.2.0-rc.2` (including the official Desktop), `0.2.1-alpha.1` and `0.2.1-alpha.2`. Includes everything from the unpublished 0.9.0-alpha.4 candidate.

### Host support

- Support the official DeepSeek Harness Desktop `0.2.0-rc.2` and DSH `0.2.1-alpha.1` / `0.2.1-alpha.2`. Earlier npm versions are refused by these hosts' compatibility gate ([#13](https://github.com/kirkchinese/CiteCiter/issues/13)). Community desktop builds are no longer supported.
- The repository root is now an installable plugin entry, so `dsh plugin add git+https://github.com/kirkchinese/CiteCiter.git#<ref>` and the Desktop plugin page's Git field work without a build step.
- Load shared DSH modules through the host's profile resolution. This fixes Topics that failed to restore on some official Desktop launch paths.

### Question cards and drafts

- Unsent answers to `ask_user_question` cards are saved per Topic, including choices, free text and the current page, and survive reloads and restarts. After a host restart an interrupted card is restored and waits for a manual answer; cancelled or stopped questions are not restored.
- Paging and submitting are separate buttons, so "Next" can no longer submit the whole card.
- Drafts save silently. Edits from several windows merge automatically; overlapping edits keep the window you are typing in. IME composition is never interrupted by a remote save.

### Tools, deletion and UI

- Tool calls, including PTC sub-calls, show success, failure, cancellation, interruption and explicit approval rejection. Question replies render as readable user messages.
- Permanent deletion writes a minimal receipt (identity and cleanup state only), so other windows release the Topic and late requests cannot recreate it.
- The image preview close button avoids the official Desktop title bar. Draft images that cannot be decoded show "无法预览" and keep the original file.
- A model failure already shown in the transcript no longer repeats as a banner.
- Appending to an existing Topic from the wheel focuses the composer once the panel is laid out.
- Board citations keep the text inside SVG and HTML diagrams.

### Removed

- The private Topic runtime used by versions before 0.8, together with Exact Fork mode. Every Topic is now a native DSH Session in its source's `citeciter/` directory. Topics still stored in the pre-0.8 layout are migrated automatically at startup when their source is available; the original logs are kept.
- Settings that no longer had an effect: default Topic mode, "allow investigating the source workspace" (applied only to pre-0.8 Topics), prompt templates and the wheel slot's content type. Values saved by earlier versions are ignored, and an invalid saved value now falls back to its default without resetting the other settings.
- The `select-model` request and the 0.3.1 `citation` create request.
- The `availableThroughSeq` field of `read_source_session`; `sourceMaxSeq`, `hasMore` and `nextFromSeq` describe paging.
- Ten DSH peer dependencies that only the private runtime used, so the host compatibility check has fewer packages to match.

## 0.9.0-alpha.3 — 2026-09-28

Targets DSH Web `0.1.7-rc.2`.

- Fix IME composition in the Topic composer (typing `ni` could produce `nni你`). Loaded drafts update synchronously; saving stays in the background.
- Remove the flickering "saving draft" text; save failures still surface.

## 0.9.0-alpha.2 — 2026-09-28

- Update checks understand prerelease versions, so an alpha `latest` tag no longer reports `registry-version-invalid`.

## 0.9.0-alpha.1 — 2026-09-28

Targets DSH Web `0.1.7-rc.2`.

- Fix installation and Typert activation on DSH `0.1.7-rc.2` ([#9](https://github.com/kirkchinese/CiteCiter/issues/9)).
- Drafts (text, references and attachment bytes) persist per Topic and restore after refresh or restart without sending.
- Free questions append to the selected, unarchived Topic; other built-in wheel actions create a new Topic. Wheel actions open the composer directly.
- Images and files from tools render under the tool card; history images open in the host lightbox.
- Learning-card examples distinguish prose from code; the learning route is off by default.
- Board screenshots work after the panel closes; archived Topics restore when a new message is accepted.
- A Topic may cite several documents; document tools report exact ranges and continuation offsets.

## 0.8.2 — 2026-09-14

Targets DSH Web `0.1.5-rc.1`.

- `read_source_session` reports `sourceMaxSeq`, `hasMore`, `nextFromSeq` and `readScope`, so models no longer mistake a short window for the whole source.
- Restore the three suggested follow-up questions after a native Topic's first answer.

## 0.8.1 — 2026-09-14

- Fix Topics failing to open on Linux when the DSH launcher is a symlink. 0.8.0 is deprecated.

## 0.8.0 — 2026-09-14 (deprecated)

Targets DSH Web `0.1.5-rc.1`. Includes the unpublished 0.7.0 betas.

- New Topics are native DSH sessions stored under the source session's `citeciter/` directory, using the host's agent preset, models, permissions, attachments, queue and approvals. Older Topics are migrated with their original logs kept.
- Creating a Topic or choosing a wheel action only prepares a draft; the model runs after a manual send. Source and excerpt references are removable draft attachments.
- New Topics are read-only by default.
- Eight-slot selection wheel, native file-preview entry, floating/docked panel, learning cards with Markdown export, optional learning route and active recall.
- `blackboard_view` lets vision models inspect the rendered board.

## 0.6.0 — 2026-09-07

Targets DSH Web `0.1.2-rc.1` on Windows.

- Adapt to the new session, sandbox, question and client APIs; Host and Client compile separately.
- The panel keeps a readable main conversation, moves below it in narrow windows and restores the host layout on close.

## 0.5.0 — 2026-09-03

Targets DSH Web `0.1.1-rc.1` / `0.1.1-rc.2`.

- Free Topics without a citation, Presenter blackboard (protocol v4), document Reader, tool-result citations, permanent deletion and update notices.

## 0.4.3 — 2026-08-28

- Restore citing committed intermediate model calls and reasoning text (regressed in 0.4.2).

## 0.4.2 — 2026-08-28

- Fix selections in lists and nested lists that could not be mapped back to the answer.

## 0.4.1 — 2026-08-26

- Fix leaked follow-up markup, stalled pagination on oversized source events and duplicate work on retries.

## 0.4.0 — 2026-08-22

- Move to DSH `0.1.1-rc.1` / `0.1.1-rc.2`.

## 0.3.2 — 2026-08-22

- Reliability fixes for selection mapping, Topic creation, model switching and lists. Targets DSH Web `0.1.0-rc.7`.

## 0.3.1 — 2026-08-21

- Read-only `glob` / `grep`, structured user questions and expandable tool rows.

## 0.3.0 — 2026-08-21

- Private Observer Topics: cite a committed model call while the source agent keeps running.

## 0.2.1 — 2026-08-18

- Fix later follow-ups being rejected after the read-only switch.

## 0.2.0 — 2026-08-18

- Durable Citation Threads with custom questions and follow-ups.

## 0.1.1 — 2026-08-17

- Add the DSH bundle declaration so `dsh plugin add` mounts the plugin.

## 0.1.0 — 2026-08-17

- First release: explain a selected passage of a DSH Web answer in a side panel.
