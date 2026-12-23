# Changelog

## Unreleased

Targets DSH `>=0.3.0-rc.4 <0.3.1-0`.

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
