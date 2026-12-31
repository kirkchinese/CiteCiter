# Changelog

## Unreleased

### Added

- Added Teach me next to Ask Citer, for text selected in a conversation, a Topic or the Reader and for an area framed there. One click sends the selection and starts a Blackboard lecture that ends with a question; until it begins, a line above the composer says how long that usually takes. Settings → Citer → Entry points hides it, and it starts hidden where Ask Citer was hidden.
- **Settings → Citer → Topics → Reasoning effort of new Topics** can start new Topics at Low or High effort instead of the main conversation's. Low thinks less before a board lecture, so most lectures start a little sooner, with boards that are sometimes plainer. If a conversation's model does not offer the chosen effort, its new Topics follow the conversation. The main conversation never changes.

### Changed

- While an answer is on its way, the first-use card for the teaching style says that a choice counts from the next question.
- Citer describes itself as a teacher on the plugin page and in the README: DeepSeek explains at the blackboard whatever you select.
- The README names the authors of the whale girl on the icon and the licence of that picture, which the MIT license does not cover.
- A question on the board shows its hint only after a click on Hint, because the hint often gave the answer away.
- The question card takes less room, so the board stays larger while you answer. The explanation after an answer is no longer boxed, cut to three lines or gone after five seconds.
- The lecture's state, such as "Writing…", stands beside the caption, so the board no longer changes its size when it comes and goes.
- The blackboard tool tells the model that its description and schema are the whole board format, so it no longer searches files and the web for it before a lecture.
- New lectures keep their writing 40 units from the board's edges, as the layout templates do, instead of writing on the board's frame; old lectures keep their places.
- A box, ellipse, circle, line, picture or graph placed by grid cells fills those cells, so doors, cards and diagrams are as large as the model laid them out and what it writes into their middle lies inside them; sizes it gives still win, a shape's label wraps or shrinks to stay inside it, and old lectures keep their sizes.
- Citer writes the scene's title at the top of boards with a title layout, from the first moment of the scene and at no cost in time, instead of leaving the band the model expects it to fill empty; a title that cannot stand inside its band is not written, the model's own heading in its first beat takes its place wherever it is put, the play cover of a scene that shows it leaves its own title out, and old lectures show no title they did not have.
- Writing placed in the cells of a box stands in the box's middle as its label, an arrow between things that stand close keeps pointing the right way, a brace under a box keeps clear of what is written below it, and lines written one below the other that reach the bottom go on in a second column or on the next panel, where the camera follows them in the live picture, replays and exports alike, instead of piling up on the last row.
- A new scene that keeps only writing from another panel opens on that panel, so the student sees what was kept.
- The blackboard tool's result names a chain that went on on another panel as a plain note, outside the warnings, and says a warning that concerns several elements once, so the model does not spend a round correcting what is fine.
- A formula the model wrote with its own `$…$`, `$$…$$`, `\(…\)` or `\[…\]` around it is drawn without them.
- Lines on the board no longer start with closing punctuation such as 「；」 after a number or a Latin word, nor end with an opening bracket such as 「（」, also where bold and plain text meet.
- Arrows, relations and other symbols the handwriting lacks take the width they are drawn with, so `x→1` no longer looks struck through.
- A focus fades out at the end of a beat that asks a question or waits and at the end of the scene, so the question, the finished board and its note show the whole board instead of a dimmed one.
- A graph takes only ranges it can draw, refusing a span too large or lost in its numbers with the reason instead of failing to paint; its tick labels carry the precision of their step, write very small and very large numbers as powers of ten such as 2×10⁻⁵, and leave out labels that would touch.
- In a graph, a filled shape may shade all of it, each part of a path closes only itself, arrowheads and moving points are cut at the graph's edge like curves, and writing placed in the graph's units far outside it is refused with its ranges while writing at its edge moves inside; an element given both cells and a position is told that its cells decide.
- The blackboard tool names the fields it did not use and what to write instead (a size on axes, a label on a dot placed by cells, points beside from and to, w and h beside a circle's r), gives the 2–5 choices a check takes, and points out two boxes of one shape on the same cells and a graph too small to read.
- A formula too wide for the board even written smaller is refused with the advice to write long words as text, and a `\colorbox` around `\text{…}` writes its text instead of the command.

### Fixed

- A document opens also when another one was closed while one of its pages was still being read. Before, every later document stayed at "Opening document…" until the page was reloaded.
- The first question on Citer's page is sent in a new DSH home. Opening Citer while DSH still made its first session cancelled that session, and Citer then ignored every question and document. Citer now asks DSH for the session it needs.
- A question the page cannot send stays in its field with the reason below it, until you change it, instead of a notice that goes after four seconds. One that only lacks a model waits in the new Topic's message box, and the page says to choose one.
- A new Topic's first title keeps the signs of a formula or of code, so a quoted `ε>0` no longer reads `ε0`.
- Chinese, Japanese and Korean inside board formulas are written in the board's chalk hand at their true width and on their own baseline, also in scripts, fractions and table cells, instead of squeezed sans text with a gap before the closing bracket.
- Question choices that letter themselves ("A. …", "B. …") show each letter once, while choices such as "1．5米" and "2．5米" keep their numbers and never come out alike.
- Lines, arrows, circles, paths and text placed in a graph's axes are drawn at the axes' coordinates and cut off at their edges like curves, instead of as a speck in the board's corner; old lectures show them in place.
- Lectures made by earlier versions keep their pictures, beats and timing in every view, after any number of reopenings: board coordinates written beside a graph stay where they were drawn, only coordinates of the graph that were drawn as a speck in the corner move into it, and their regions, margins and bold stay as they were.
- A highlight on a formula covers its fractions, and a line or arrow placed only by grid cells is drawn across them.
- Bold numbers and Latin words on the board are readable at the size of a docked board and on a phone, instead of melting into one blot.
- A highlight on a shape, table, cell or picture covers the thing itself, inside its outline, instead of a band that sticks out at its sides.
- `\boxed`, `\fbox` and `\enclose{box}` frame a formula instead of hiding it under a solid block, `\colorbox` lies dim behind its content, `\bbox` and `\enclose` work, and `\%`, `\&`, `\$` and the other escapes in `\text{}` show the character without its backslash.

## 1.0.0-alpha.5 — 2027-01-01

Targets DSH `>=0.3.0-rc.4 <0.5.0-0`.

### Changed

- Rebuilt Citer around DSH sidebar tabs. Topics gained the native conversation view, composer and approval controls.
- Selection actions opened drafts by default. Only actions set to Send asked the model immediately.
- Set Linux Desktop shortcuts to `Ctrl+Alt+E` for Citer home and `Ctrl+Alt+I` for the Topic composer to avoid keys reserved by DSH.
- Added Send back to place a Topic answer or selection in the main conversation's draft.
- Blackboard lectures began playing beat by beat, with captions, optional voice narration and questions about the displayed moment.
- Added PDF reading, area selection and citations that reopen the source. Readers could choose between an excerpt and access to its pages or blocks.
- Teacher mode switched from automatic model calls to local markers with a review preview.
- Moved Topic storage out of source conversations. Added resumable conversion that kept earlier files intact.
- Removed the desktop pet, selection wheel and floating panel. Idle views stopped polling.
- Removed learning cards and the learning route.

### Changed since 1.0.0-alpha.0

- Combined the Topic list and conversation in one Citer tab. Added a title switcher and an option to open a separate tab for comparison.
- Restored Topic search by title and first quote. Added draft starters and links back to quoted messages.
- Added the Topic title and time to quotes sent back to the main composer.
- Added a choice of teaching style and an editable learning profile shared across Topics.
- Added optional read-only Obsidian lookup. The model provider receives the vault path and excerpts the model reads.
- Made the Blackboard fit resized windows and added a clickable lecture outline. Reopening a board in the same window restored its paused position.
- Added a speaker button, a billing notice and recovery options for unavailable audio. Limited narration to one window per Topic and added a way to switch windows.
- Kept audible lectures playing while hidden. Silent playback paused and resumed automatically without overriding manual pauses.
- Added timed question cards. Answering continued the lecture immediately and saved the answer for the next message in that Topic.
- Fixed misplaced plot labels and missed highlights in lists, tables and code.
- Stopped prompting after a completed conversion. Settings now show unresolved items and let you retry.

### Changed since 1.0.0-alpha.1

- Restored codebase change notices on Topic messages. Choose the default file list, include diffs or turn the check off.
- Restored optional suggested follow-ups, off by default. Clicking a question adds it to the draft without sending it.
- Added a browser player for a second screen on the same computer. It can take over narration; answers stay in DSH.
- Added Topic usage totals and a shortcut to the current Topic's context statistics when dsh-context is available.
- Moved teaching style to the first settings page. Added controls for question frequency, lecture length, learning note updates and where questions and boards open.
- Added a model picker for new Topics and controls for showing or hiding Citer entry points.
- Hid the conversion prompt on fresh installations without earlier Citer data.

### Changed since 1.0.0-alpha.2

- Added Explain these changes after a turn that edited files. A new Topic walks through the actual lines, why they changed and which callers are affected.
- After a restart, Citer can rebuild changes from recorded file edits. Changes made by shell commands are missing from that comparison.
- Added settings to start code lectures on the blackboard or in the editor and to hide the Explain these changes entry.
- Expanded credential checks in code changes, workspace comparisons and learning notes to cover more formats, including cloud access keys and signing keys.
- Added key points for PDFs. The model marks up to 40 pages on the original layout and explains each mark in a card beside it. The panel shows the range, model, estimated tokens and the limit at which a run stops by itself, before anything is sent.
- Added a comparison of papers with code. Passages and formulas appear next to the lines that implement them, with differences and missing steps named.
- Learning notes now cover who you are, what you showed you understand and what is still unclear, each with its date and basis. Notes worded like your question come along with it.
- Added Review profile, which drafts a request to merge duplicates and settle contradictions. Single notes can be deleted.
- Added an option to consult the main agent's notes about you in the current project, off by default.
- Added saving a lecture or a Topic as an Obsidian note, off by default. It uses no model and only creates files in its own folder.
- A lecture reopened at its start shows its title and a play button instead of an empty board.
- Gave reader notes their own button, separate from highlights.
- Corrected PDF minus and comparison signs when the printed shape contradicts the text layer. Existing highlights still point to the same characters.
- New Topics now work in the folder the conversation uses at that moment, not the one it started in.
- Kept every reader control reachable in narrow panes. Controls that do not fit move into the More tools menu.
- Raised the PDF limit to 5,000 pages, explained why a file cannot open, and stopped indexing scans by their headers or footers alone.

### Changed since 1.0.0-alpha.3

- A Topic now works like any DSH conversation. It runs the preset of its source conversation, with the same tools, skills and project instructions, and only DSH's permissions decide what it may do. Before, a Topic had seven host tools, no shell and no skills, also with full access. What you wrote as the persona of a preset applies in its Topics too.
- A new Topic takes the permission of its conversation, and its model also when that conversation is closed. Before, new Topics started read-only; the setting Start new Topics read-only brings that back.
- The left navigation opens Citer as a page: documents with covers, the Topics of all conversations, your profile, and a Topic with its document, board or code lecture large beside the conversation.
- A further lecture in a Topic starts at its own first step instead of playing the earlier one again. Replay repeats the newest lecture.
- A small slip of the model beside one step no longer stops the rest of a lecture. Significance stars such as .08*** appear as written instead of losing two of three.
- Boards converted from earlier versions are readable again: filled panels have no chalk grain, dark titles no longer vanish on the dark board, and formulas and tables show without their markup.
- The first message of a Topic tells the model where the source conversation works and which files it changed last, so it no longer explains a file of the same name in another repository.
- The model can read the whole of any document quoted, asked about or opened in a Topic, without a limit per turn. It also knows which document is open beside the Topic and at which page, so "explain this page" works without a quote.
- A memory plugin such as Recollect now works in Topics as in any conversation. The switch "Also use the main agent's memory" is gone, because it did the same thing a second time.
- Key points and code comparisons no longer estimate tokens or stop by themselves. A run shows the tokens used so far, as DSH counts them, next to the stop button.
- A code comparison says why a passage has no counterpart. When most passages have none, it also says whether the folder looks like the code of the document.
- Scheduled tasks can target a closed Topic. Closing a tab no longer stops the subagents and background jobs of a Topic.
- Explain these changes now covers files outside the working folder and turns that changed documents. A file that cannot be explained says why, with the line that looks like a credential. Its Topic takes the permission of new Topics; before, it was always read-only.
- Plain sentences in Markdown such as "Token: at most 256 per image" no longer count as credentials.
- Key points and code comparisons started from a file preview now always appear. They show the page being read and a stop button, and a second click shows the running job instead of starting another.
- A Topic has the same title everywhere, taken from its quote or first message until the title model writes one.
- Leaving a full-screen blackboard by any route restores the layout it was opened from. Jumping to a source message keeps the sidebar open beside it.
- Ask a Topic to find and open a document, such as "find that survey and walk me through it". It looks in paths the conversation named, the library and the project folders, and opens the document beside the Topic.
- The button Read with Citer in a file preview now carries its name, and a new Topic offers a starter for opening a document.
- Page numbers in answers are links. A click turns the reader to the cited passage. A document opens at the page you ask about.
- Key points and code comparisons run in the Topic the reader names, started by a button or in words. The reader header names that Topic, and the Topic header opens its document. Deleting marks keeps the conversation. A Topic that an earlier version made for one run is an ordinary Topic now and takes further runs, questions and lectures.
- A document shows the marks of every run and conversation together, the newest on each page. Each run can be hidden, shown alone or deleted, and hidden runs stay hidden when the document opens again.
- Steps in a Topic read as plain sentences such as "Read pages 1–4", and a click goes to that place.
- A Topic can show pictures in its answers, also from outside the working folder.
- After a restart, reader tabs show the names of their documents at once, and file previews open again.

### Changed since 1.0.0-alpha.4

- Citer runs on DSH 0.4 as well as 0.3, from one package. Topics made on DSH 0.3 open as before. DSH 0.4 converts its own storage, so a DSH home that 0.4 has opened cannot go back to 0.3.
- The model can read all of the conversation a Topic belongs to, with every message in full, also the reports of subagents, scheduled messages and your answers to question cards. Before, it got 24 KB at a time, about 8,000 Chinese characters, long messages were cut, and there was no way to the rest.
- The model can open the pictures and files you sent in the main conversation. Before, a Topic did not know of them.
- A region framed in a PDF goes to the model as a picture with your question. Before, the model had to fetch it in an extra step.
- The model gets more of everything else it reads too, and never a part that looks like the whole. One read of a document brings up to 45,000 characters; before, it was about 11,000 Chinese ones. Outlines, lists and lecture reports are complete, and where a text is still cut, the model is told how to read the rest.
- A quote from the beginning of a very long conversation is located too. Before, Citer searched only the last 4,096 events and called it unverified.
- A Topic can start a subagent that inherits its conversation. Before, that failed.
- Quoting a second passage right after the first works. In an open Topic, Ask Citer puts the quote into the message box at once and no longer takes away the text you are selecting. Before, a late quote took it, and the button for the second one never appeared.
- In a Topic, the button also appears when a selection starts or ends just outside an answer, for example on the line below it.
- A Chinese passage of up to 18,000 characters can be selected in the reader. Before, it was refused above about 6,800.
- Quoting more than 20,000 characters says that only the beginning was quoted. Before, the rest was dropped without a word.
- The message box of a Topic takes your text wherever the Topic is open. Before, with the same Topic open beside the conversation and on Citer's page, you could type into one of the two boxes, but the text never arrived and could not be sent.
- A picture or file dragged into the window goes to one message box: the Topic's when you drop it on the Topic's side, else the conversation's. A mark shows the Topic's side while you drag. Before, both boxes took it, also a Topic hidden behind another tab.
- Going back from Citer's page to the conversation keeps the Topic open beside it. Before, the tab fell back to the list of Topics.
- A link to a whole page only turns to that page. Before, it tinted all the text on it, also over the marks.
- A lecture or document made for your question opens and plays by itself on a slow computer too, and after a short loss of the connection. Before, a page that learned of it late showed nothing or left the board paused. Reopening an old Topic still opens nothing by itself.
- A Topic that stopped updating after a short loss of the connection now goes on by itself. Before, only a reload helped, although the model kept working.
- A document stays usable after a loss of the connection. Before, quoting from it failed until the page was reloaded.
- When the connection to DSH is down, Citer says so in plain words, and only for something you asked for. Before, it showed DSH's diagnostic text as soon as you clicked into a Topic.
- In DSH Web opened from another computer over plain http, documents open and import, and key points and code lectures start. Before, those clicks did nothing.
- A closed Topic stays loaded for one more minute, so switching back is immediate. The time can be changed in the advanced settings; 0 releases it at once, as before.
- Branch into a new conversation, below a Topic answer, opens an ordinary conversation with the history up to that answer, in the model and permission of the Topic. Before, nothing happened.
- DSH's optional translation of the model's thinking works in Topics too. The translation is kept with the Topic and shows again without a new request. Before, every Topic said that translation was unavailable.
- Long messages of yours in a Topic start folded to their first lines. Expand shows the whole text. The main conversation still shows them in full, as DSH does.
- The model knows when you quote its own answer from the same Topic. Before, Citer searched the source conversation for it and called the quote unverified.
- A question asked on Citer's page, or a document opened there, can stand beside no conversation. Before, it was tied to DSH's unused new session and turned up beside whatever conversation came next.
- Key points are no longer refused because the PDF prints other quotation marks than the model types.
- Citer's page lists archived Topics too, so that one archived there can be restored there.
- A floating board gives a code lecture more height, so the code stays large enough to read.
- A lecture part that fails the check says so in plain words, and the model sends only the missing part again.
- Answers and the question of a Teacher mode review quote words of the conversation instead of its internal numbers.
- The next steps above the message box start with the page you see. They go on to the next page only after an answer about it.
- After you pick a suggestion, a line above the message box says that its text was filled in and not sent yet.
- Compare code is offered only when the working folder or the repository of the document holds code.
- A first question without a chosen model waits in the message box and says so. Before, it failed with an error of the model provider.
- A note saved to Obsidian that is longer than 2 MB names the Topic that holds the rest.

## 0.9.0 — 2026-09-28 to 2026-12-08

Prerelease series only. Use `0.9.0-beta.14` on DSH `>=0.2.0-rc.2 <0.2.3-0`. Betas 15 to 17 targeted DSH `>=0.3.0-alpha.1 <0.3.1-0`.

### Added

- Added official Desktop support and installation from Git ([#13](https://github.com/kirkchinese/CiteCiter/issues/13)).
- Added a sidebar tab, selection toolbar, animated boards, document citations and optional Teacher mode.
- Saved drafts and unfinished question cards across restarts. Added per-Topic usage and context details.

### Fixed

- Restored installation on DSH Web 0.1.7-rc.2 ([#9](https://github.com/kirkchinese/CiteCiter/issues/9)) and fixed duplicate input during Chinese composition.
- Fixed slow startup with large session collections, broken emoji in source excerpts and Topic failures with Codex Connect.
- Excluded incompatible DSH 0.2.3 prereleases so the host refused the plugin instead of loading a broken interface.

## Earlier releases

| Version | Date | What changed |
| --- | --- | --- |
| 0.8.0–0.8.2 | 2026-09-14 | Introduced native Topics, learning cards and board inspection. Deprecated 0.8.0, fixed Linux launch and restored follow-ups. |
| 0.6.0 | 2026-09-07 | Adapted to DSH Web 0.1.2-rc.1 and improved the panel layout in narrow windows. |
| 0.5.0 | 2026-09-03 | Added Topics without citations, a Blackboard, a Reader, tool-result citations and permanent deletion. |
| 0.4.0–0.4.3 | 2026-08-22 to 08-28 | Supported DSH Web 0.1.1 release candidates and fixed selection mapping, pagination and retries. |
| 0.3.0–0.3.2 | 2026-08-21 to 08-22 | Allowed questions while the source agent ran. Added file searches, structured questions and expandable tool rows. |
| 0.2.0–0.2.1 | 2026-08-18 | Saved citation threads and added custom questions and follow-ups. |
| 0.1.0–0.1.1 | 2026-08-17 | Explained a selected answer in a side panel and fixed plugin mounting. |
