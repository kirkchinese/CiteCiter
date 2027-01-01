# Citer architecture

DSH runs and renders a Topic as a native session. Citer owns its files, evidence and teaching tools. See [design rules](../CLAUDE.md), [product rules](product.zh.md) and [build and lab commands](../CONTRIBUTING.md).

## Where to start

| Area | Entry points |
| --- | --- |
| Plugin host | [Mount](../packages/citeciter/src/host/index.ts), [Remote service and feature mixins](../packages/citeciter/src/host/remote.ts), [Topic extension points](../packages/citeciter/src/host/feature.ts) |
| Wire | [Core schemas](../packages/citeciter/src/shared/protocol.ts), [method registry](../packages/citeciter/src/shared/typert.ts), [resource addresses](../packages/citeciter/src/shared/addresses.ts) |
| Plugin client | [Contributions](../packages/citeciter/src/client/index.tsx), [actions and drafts](../packages/citeciter/src/client/controller.ts), [resource router](../packages/citeciter/src/client/resources.ts) |
| Lecture engine | [Protocol and compiler](../packages/lecture-engine/src/index.ts), [player](../packages/lecture-engine/src/player/index.ts), [worker](../packages/lecture-engine/src/worker/host.ts) |
| Reader | [Document model](../packages/reader/src/model.ts), [extraction](../packages/reader/src/node.ts), [viewers](../packages/reader/src/react.ts) |
| Lab | [CLI](../packages/lab/src/cli.ts), [browser](../packages/lab/src/browser.ts), [traffic recorder](../packages/lab/src/traffic.ts) |

The plugin translates between DSH and the two independent libraries. The [build](../packages/citeciter/scripts/build.ts) bundles both libraries. The browser loads the workspace, profile editor, board and reader views on demand.

## Storage

The [bundle patch](../packages/citeciter/cordis.patch.yml) sets the root. The tree shows ownership, not a list of files guaranteed to exist.

```text
$DSH_HOME/citeciter/v1/
  catalog/                            Topic records and deletion markers
  topics/<project>/<topic>/           isolated JSONL session logs
  assets/<topic>/                     Topic-local assets and recovery data
    reader/                           citation receipts and selected images
    code/                             frozen file bodies and lecture manifest
    paper/<run>.json                  one run of marks or code pairs inside an ordinary Topic
    paper/removed.json                runs the owner removed, which the log still names
    paper.json                        the first run of a Topic that an earlier version made for it, only read
    paper-context.json                picked passages and preferred code folder
    notes.json                        latest Obsidian save receipt, not the note
  receipts/deleted/                   completed Topic deletions
  workspace/                          shared repository snapshots and per-Topic cursors
  profile/
    profile.md                        teaching style, background and subject index
    <subject>.md                      knowledge, uncertainties and preferences
    answers-<digest>.md               pending board answers for one Topic
  library/
    staging/                          uploads and temporary workspace copies
    books/<id>/
      manifest.json                   edition and unit count
      state.json                      position and annotations
      origin.json                     absolute path the bytes were last read from
      revisions/<digest>/             source.bin, parser metadata, derived index and cover.png
  migration/                          conversion receipts, diagnostics and state markers
```

The [catalog](../packages/citeciter/src/host/catalog.ts) publishes records atomically. Deletion marks the record, revokes leases, removes the Topic's log and assets, then leaves a receipt. Loading the catalog finishes interrupted deletions. DSH owns its projection caches.

## Workspace and Topic lifetime

The [workspace](../packages/citeciter/src/client/workspace.ts) pins one selected Topic per source. Back, switching Topics and closing the page release its pin. Simply hiding the page does not. Separate tabs keep their own pins for side-by-side reading.

The list and [switcher](../packages/citeciter/src/client/topic/topic-bar.tsx) search catalog titles and first-quote excerpts, not logs. The [catalog fold](../packages/citeciter/src/host/catalog-facts.ts) derives missing facts on restore and updates them from new events.

DSH persists drafts. The [draft index](../packages/citeciter/src/client/drafts.ts) stores only `empty` or `draft` per Topic without turns in browser storage. Short previews stay in a bounded per-window memory cache. A missing marker cannot establish that a Topic is empty.

1. [Prepare](../packages/citeciter/src/host/topics.ts) resolves the source and target. A new Topic starts as a catalog record with a model choice and excerpt title. Preparing a quote does not send it.
2. The [tab resource](../packages/citeciter/src/client/topic-lease.ts) opens an `attach` stream. The first [lease](../packages/citeciter/src/host/residency.ts) creates or restores the agent with `createFromData`. Concurrent leases share that work.
3. `origin: 'side'` hides the Topic from ordinary navigation. `parentSession` identifies its source. A resident Topic remains visible to host session services; [exclusions](../packages/citeciter/src/host/exclusions.ts) cover log upload and session telemetry.
   A Topic made on the page beside no conversation has `standalone` in its record. Its `parentSession` only gave it folder, model and permission: it is never the active Topic of that session, gets no source reader, and its briefing says that there is no source. DSH drops the work on its first session when the reader opens another panel meanwhile, so when no session is there the page's [seat](../packages/citeciter/src/client/page/seat.ts) asks DSH for one through `workspaces.initializeDefault` and `uiWorkspace.connectWorkspace`, as DSH does itself.
4. The client retains the session and [embeds the host conversation](../packages/citeciter/src/client/topic/topic-tab.tsx). DSH follows the session for messages, approvals and composer state. Citer does not stream a second transcript. A Topic can be open in the side tab, in a tab of its own and on the page, but [one seat](../packages/citeciter/src/client/topic/seats.ts) renders its conversation, the newest one on screen: DSH binds a session's one composer editor to the composer that mounted last, and any other one takes text that never arrives.
5. Closing the stream releases its lease. An open lecture stream, a running turn, a subagent or a background job can keep the Topic resident. After the last release it stays for one more minute by default, because the host cannot tell a closed tab from a lost connection. Disposal closes the agent and releases feature state.
6. After a longer loss, DSH's follow of the conversation can reach the host before the lease has restored the Topic, and then it stays failed. The tab resource opens it again, once per lease generation.

The [persistence mount](../packages/citeciter/src/host/persistence.ts) isolates only `sessionPersistence`. The host still supplies the agent runtime, session store and state services. A host service called from inside the domain resolves `sessionPersistence` there, so the mount also hands out the host `sessionData` as the plugin context outside the domain sees it.

DSH's optional translation of the model's thinking and its read-aloud look a conversation up only in the host root's `sessionPersistence`, where a Topic has none. While the host's row of such a plugin is active, a [mirror](../packages/citeciter/src/host/plugin-mirror.ts) runs a second instance of that same plugin inside Citer's domain with the row's configuration, in a realm of its own, because the Gateway serves only the host root's service of that name. The [translator's](../packages/citeciter/src/host/reasoning/mirror.ts) results then land in the Topic's own log, and the [read-aloud controller](../packages/citeciter/src/host/read-aloud/speech.ts) finds a live or stored Topic. In the browser, Citer [shadows the bundle's slot entries](../packages/citeciter/src/client/topic/shadow.ts) one priority lower with the same components, which get exactly the bundle's props outside a Topic. Inside a Topic, translation requests go to Citer's instance, and the read-aloud control gets [Citer's reader](../packages/citeciter/src/client/topic/topic-reader.ts), adapted from the bundle's, which does not export it. One [voice](../packages/citeciter/src/client/voice.ts) speaks in a window at a time, the one started last: the board's narration, a reading in a Topic, or DSH's own reading or audition.

[TopicSessionData](../packages/citeciter/src/host/topic-session-data.ts) binds state reads to the host and writes through one private JSONL handle. DSH's 在新对话中分支 under a Topic answer forks it into an ordinary conversation: the child is created through the outside `sessionData`, so its whole history lands in the host root, with the stored cwd of the Topic's conversation, because DSH attaches a session only to the Workspace of its own folder.

A scheduled task may target a closed Topic. DSH looks for the Session only in its own store, so the runtime answers `schedule/resolve-agent` for Topics and holds the restored one until the message has opened its turn. An archived Topic refuses it with the error DSH uses for its own archived conversations. Subagents of a Topic are ordinary DSH subagents in DSH's store, also one that inherits the Topic's history; the exclusions treat them like their Topic.

## Requests and evidence

[Agent composition](../packages/citeciter/src/host/composition.ts) mounts the preset of the source conversation. A Topic therefore has the tools, instructions, skills and context of an ordinary conversation, and DSH's sandbox and approvals alone decide what it may do. Citer adds a persona in a prompt section of its own after the one of the preset, its own tools and its notices, and denies no tool of the host. Tools are native calls even under a preset with a program tool, because the board draws from streamed arguments. Where a preset lacks file, search, web or question tools, Citer mounts them.

The first message carries a [briefing](../packages/citeciter/src/host/workspace/briefing.ts): the folders the source conversation worked in with their branches, and the files it changed last by absolute path. It reads a bounded window of the newest events. For anything else the [source reader](../packages/citeciter/src/host/source-reader.ts) returns any part of the source conversation, up to all of it, and shortens no message. A long answer then follows DSH's own rule for long tool results: the model sees the beginning and the end and the path of a file with the whole text, which it reads and searches with its ordinary tools.

A manual send, 上黑板讲 (`Teach me`) or a configured direct-send preset admits an ordinary message. The pre-step listener matches its quotes and appends an [evidence notice](../packages/citeciter/src/host/evidence.ts) to the Topic. It looks among prepared drafts first, then in the Topic itself, whose log is in memory, and last in the source conversation. Unmatched text stays unverified.

Code lectures create [Topics of their own](../packages/citeciter/src/host/topics.ts) with the material frozen before submission. Marks and code comparisons run inside Topics (see [runs inside a Topic](#runs-inside-a-topic)). Up to alpha.3 each run had a Topic made for it; such a Topic is an ordinary one now, and that run is its first. [A feature](../packages/citeciter/src/host/feature.ts) says with `applies` which Topics get it.

Citer's tools draw their own rows in the Topic through `tool.call.toolview`. A pure [model](../packages/citeciter/src/client/tools/model.ts) turns arguments, result text and presentation meta into a sentence and a place; data of an unknown shape falls back to DSH's generic row. The row checks meta fields by hand instead of importing the shared schemas, so its lazy chunk stays small.

A row never opens a document by itself, because on a slow page it may mount late or never. A [watcher](../packages/citeciter/src/client/new-calls.ts) tied to the Topic lease reads the event window instead. A `tool/call` or `tool/result` above the newest seq the window held when the page opened the Topic is new; after a reconnect, only events above the last one seen are. A new lecture opens the board, or brings its tab to the front when another one covers it, and plays from its first step unless the board already plays. A new `citer_open` result opens its document. Both happen once per call, and only while the Topic is on screen and no other board plays. A lecture row rendered while the model still writes opens the board earlier through the same claim.

Starters and [follow-ups](../packages/citeciter/src/client/topic/follow-ups.tsx) append to drafts. Sending back quotes the Topic in the source composer, not its log. [Source links](../packages/citeciter/src/client/entry/source-links.ts) use host history and Citer's actions.

[Teacher mode](../packages/citeciter/src/host/teacher/feed.ts) watches new source events while the [review control](../packages/citeciter/src/client/teacher/index.tsx) is active. Bounded local rules produce markers. Accepting one adds a quote and question to the draft.

## Workspace snapshots

When enabled, the [workspace check](../packages/citeciter/src/host/workspace/feature.ts) runs on each ordinary Topic submission. A two-second deadline protects message delivery. The first successful local Git check establishes that Topic's baseline.

Each [snapshot](../packages/citeciter/src/host/workspace/snapshot.ts) records HEAD and a bounded overlay of changed, non-ignored paths. Git operations leave the repository untouched. Topics share a per-root pool with independent cursors. Deleting the last owner removes the pool.

The [report](../packages/citeciter/src/host/workspace/changes.ts) combines net changes with available DSH turn summaries and Topic edit evidence. A logged notice carries file metadata or bounded patches. The read-only `workspace_changes` tool accepts only paths from that turn's report. A cut names the exact call that brings the rest. With DSH's spill store the answer of the tool is whole, because DSH keeps what it does not show.

## Profile and Obsidian

The [store](../packages/citeciter/src/host/profile/store.ts) keeps dated learning points. Local [retrieval](../packages/citeciter/src/host/profile/recall.ts) matches them to user messages. Updates require a user-started turn and an enabled profile setting.

The memory of the main agent is not Citer's: a memory plugin such as Recollect reaches a Topic as it reaches every conversation, through its own prompt section and messages.

Preference and vault changes reach resident Topics as logged notices on the next submission. Board answers wait for a submission in their own Topic. Acknowledgement follows the committed notice, so a failed send cannot silently discard an answer. Deletion clears pending answers.

The [vault adapter](../packages/citeciter/src/host/profile/vault.ts) supplies the selected path to the prompt, not a copy of the vault. Topic file tools search and read the notes; whether they may change one is a matter of DSH's permission.

An explicit [export](../packages/citeciter/src/host/notes/saves.ts) combines lectures, answers and chat without a model call. The browser renders end frames. The [writer](../packages/citeciter/src/host/notes/write.ts) creates images before Markdown and never replaces files.

## Blackboard

1. The model calls `board_lecture`. While arguments arrive, the [live tap](../packages/citeciter/src/host/board/feature.ts) passes deltas to the [scanner](../packages/lecture-engine/src/stream/scanner.ts).
2. The [lecture](../packages/citeciter/src/host/board/lecture.ts) streams accepted beats provisionally. On commit, the [projection](../packages/lecture-engine/src/projection/fold.ts) pairs arguments with result metadata. An abort drops the provisional beats.
3. The [board session](../packages/citeciter/src/client/board/session.ts) feeds the player. The rendering worker draws to OffscreenCanvas, with an inline fallback. The player coordinates captions, controls and optional [speech](../packages/citeciter/src/host/board/speech.ts).
4. Calls and live beats carry the turn that asked for them. A new turn opens a round at its own first beat; a lecture that is still playing is not cut off, and replay repeats the newest round.
5. `board_inspect` reports layout and timing. For image-capable models an open board can return requested frames through the same stream and a capture reply.

The [board page](../packages/citeciter/src/client/board/board-page.tsx) fits the canvas around controls and questions. The outline seeks by beat. A per-window bookmark restores a paused position; explicit playback from a lecture card starts at that call instead.

The host authorizes one speaker per Topic. A connected board can request a transfer with `claimVoice`. The lecture stream carries the initial speaker state and changes. Closing the speaker's last stream releases ownership.

When hidden, narrated playback keeps its clock without drawing. Silent playback pauses and resumes on return unless the user paused it. A question countdown stops on hover, focus or a hidden silent board. Answers go to the profile store without calling the model.

## Code lectures

The [entry](../packages/citeciter/src/client/entry/change-row.tsx) requests one turn's comparison on demand. If DSH lost it, [reconstruction](../packages/citeciter/src/host/code/log-set.ts) uses recorded file operations, not shell activity. The host freezes checked files or hunks in the Topic.

The [resolver](../packages/citeciter/src/host/code/source.ts) checks lines, quotes and affected symbols. A relative path may name a file in the working folder and a changed one elsewhere, as `README.md` often does; the resolver takes the one that fits and asks when both do. An effect it cannot verify is left out with the reason, and the part keeps the others. The [compiler](../packages/lecture-engine/src/code/call.ts) puts board beats and editor positions on one timeline. Replay uses pinned results, not live files.

[Material](../packages/citeciter/src/host/code/material.ts) may lie outside the working folder. A lecture names files relative inside the working folder and absolute outside it, so tools, the file opener and notes find the same file without a second root. The picker names the repository of the outside files (nearest `.git` below the home folder) or the folder they share. Every file left out carries its own reason; `protected` survives only in older lectures.

## Second-screen player

A click opens a [loopback listener](../packages/citeciter/src/host/board/screen.ts) for one Topic on a random port. The [browser player](../packages/citeciter/src/client/board/screen.tsx) exchanges a single-use ticket for a viewer session. It receives no DSH credentials or transcript.

The page follows updates under its own lease. It can fetch only published lecture file keys and claim enabled narration, not submit answers. Replacement or revocation ends the view immediately. A disconnect releases the speaker and starts a short reconnect deadline.

## Reader

1. The [library](../packages/citeciter/src/host/reader/library.ts) stages uploads before publishing an immutable revision. A [workspace view](../packages/citeciter/src/host/reader/views.ts) checks the file version before saving a copy.
2. The [scheduler](../packages/citeciter/src/host/reader/scheduler.ts) prioritizes foreground reads over indexing. PDF.js extracts page shards in an isolated process. The browser requests byte ranges by handle. The host closes the handles of a lost connection; the [reader page](../packages/citeciter/src/client/reader/page.tsx) then opens the same input again and keeps its place, selection and cards. Markdown and text use [source-mapped blocks](../packages/reader/src/flow.ts).
3. The host [validates anchors](../packages/reader/src/anchor.ts) before preparing a receipt. A committed quote, question or `citer_open` result makes a document [known](../packages/citeciter/src/host/reader/evidence.ts) to the Topic; a draft does not.
4. [Reader tools](../packages/citeciter/src/host/reader/tools.ts) read any known document whole. The model names it by alias, citation or title. One result holds at most 45,000 characters and ends with the exact call for the rest: DSH shows 50,000 and would cut the middle out of a longer JSON answer. A refusal says what is wrong and what is really there. Valid citation IDs in answers resolve to saved anchors, not model-supplied paths.

The [glyph check](../packages/reader/src/glyphs.ts) compares suspicious PDF characters with drawing commands. It corrects only unambiguous minus and inequality signs. Uncertain mappings stay flagged, preserving offsets for existing selections.

A preview of bytes the library already holds opens that library document, so marks, notes and the reading place follow one `documentId` and a later save cannot swap it.

### Opening documents

`citer_open` with a query searches in one call, in [this order of trust](../packages/citeciter/src/host/reader/find.ts): document paths the source conversation names (file-tool arguments and written paths in its newest events), the library, the Topic's working folder, then folders of files the source touched outside it. Folder walks go by name only, skip hidden and build folders, links that lead out and DSH's home, and share one entry and time limit, so a search never scans a disk; a cut search says so. Equal bytes count once. One clear winner opens; otherwise the model gets at most eight candidates and asks the user.

Opening publishes the file into the library, deduplicated by digest, records `origin.json` for the comparison's repository and logs an `open` receipt, so the log alone rebuilds which documents the Topic knows.

`TopicRecord.document` follows the last document a Topic opened, asked about or marked. Together with the run index it names the Topic a reader belongs to (`documentTopic`) without reading logs.

### Citation links

Reader tool results give the model Markdown links to `https://cite.invalid/C…`, worded in the user's language. The reserved `.invalid` host never resolves, so a link that escapes Citer leads nowhere. The fold accepts the link form and the older `[cite:C…]` form outside code. A capture listener on Citer's [Topic root](../packages/citeciter/src/client/topic/topic-tab.tsx) claims every such link, including modified clicks and Enter, and resolves the id with `readerCitations` against that Topic's receipts only.

A document quote reads `<label>\n<passage>`. Its receipt id is derived from the kind, the Topic and the whole text, so the same passage drafted twice is one receipt and an edited quote claims nothing.

### Runs inside a Topic

A run is one turn of a Topic on one document, with an id of its own. The run an old paper Topic was made for has the Topic's id and lives in `paper.json`, which Citer only reads.

- A click run sends one visible message and inserts a `citeciter-paper` notice after it in `agent/pre-step`, matched by message id. The notice carries the whole record and the working instructions, so they stay out of every persona and the [log alone](../packages/citeciter/src/host/paper/turn.ts) rebuilds the run. A click while the Topic answers is refused; nothing is queued.
- A spoken run starts with the first mark or pair on a known document. Its working guide comes once per turn in the first `paper_page` result. Every result names its run.
- The end of the turn settles the state. Restoring a Topic ends every open run as `stopped`, so a restart never resends anything.
- `TopicRecord.papers` is the index; the runtime keeps edition → runs in memory, so `paperFollow` sends the sets of every Topic and source for that edition without a scan. Loading rebuilds a missing index from the Topic's `paper/` folder, because older releases drop the field when they rewrite a record. Restoring rebuilds missing sets from the log.
- `paper/removed.json` lists the runs the owner removed. The log still names them, so without the list a restore would bring them back. Removing a run never deletes its Topic.
- The counter shows the tokens of the run's turn as DSH counts them. Nothing but the user and the end of the turn stops a run.
- Pages may be read and marked in any order and as often as the model likes. The host looks for the quote in the named lines, then on the page and its neighbours; it refuses an item with the reason and the real text, and a later item on the same passage replaces the earlier one.

The reader draws, per page, the newest visible run that covers it ([visible.ts](../packages/citeciter/src/client/reader/paper/visible.ts)). Only mounted pages draw marks.

For a [code comparison](../packages/citeciter/src/host/paper/code.ts), the chosen folder is where the search starts; files may lie anywhere the conversation can read. The host resolves the actual lines of a named file, never shows a key or `.env` file, and derives the searched files from the tool results of the turn. A passage without counterpart is an ordinary result that says which case it is. Matching a passage to code remains a model judgement.

### Placement and floats

A document the model opens appears beside the Topic only while that Topic is on screen, at most once per document and Topic in ten minutes after a close, and follows the `boardAutoOpen` setting ([placement](../packages/citeciter/src/client/reader/placement.ts)). DSH adds tabs only to docked panes, so a second floating reader or board cannot join the first panel. The [float registry](../packages/citeciter/src/client/floats.ts) measures Citer's open floats at the call, and [`belowTitles`](../packages/citeciter/src/client/float-place.ts) moves the new panel below their title bars.

## The page

The left entry "Citer" opens a [page](../packages/citeciter/src/client/page/index.ts) in DSH's centre column. It shows the Topics, documents, boards and profile of the sidebar with more room: a home, a Topic with its stage (document, board or code) beside the native conversation, and the profile. Only the entry and a small store of requests load with DSH; the [shell](../packages/citeciter/src/client/page/shell.tsx) and each view load on first use.

While the page is on screen DSH has no right sidebar. Everything that would open a tab asks the page first and lands on its stage; a file or a message of the source conversation leaves the page. A Topic shows in one place at a time, so its lease moves without a second restore. The page remembers ids only.

The `topics` stream without a source lists the Topics of all conversations from the rows in memory.

## Conversion

The Topic list checks conversion state. When needed, a once-per-host probe looks for legacy directory markers without opening transcripts. Only an explicit start or retry triggers full [discovery](../packages/citeciter/src/host/migration/discover.ts).

[Conversion](../packages/citeciter/src/host/migration/migration.ts) records each copy and marks a finished pass complete even with unresolved items. Settings expose diagnostics and retries. Receipts prevent duplicate imports. Stopping closes the stream without completing the pass.

The [legacy board adapter](../packages/lecture-engine/src/legacy/v4.ts) interprets earlier drawing calls on replay.

## Client size

The [build](../packages/citeciter/scripts/build.ts) fails when `lib/client.js`, the script every page loads, exceeds its budget. Feature words therefore live in their own locale namespaces, which [`lazyLocale`](../packages/citeciter/src/client/locale-loader.ts) registers when the feature's chunk resolves, before it renders. The entry script carries only the `citeciter` namespace; a key missing from a feature namespace falls back to it.

## Runtime cost

- Idle: no polling, periodic calls, timers or animation frames. A released Topic schedules one release deadline, not a recurring refresh.
- Open: a catalog load reads metadata. A cold restore folds that Topic's log once. A new [Topic feed](../packages/citeciter/src/client/topic-feed.ts) gets a baseline for one source.
- Steady state: O(delta) per update. Fold appended events and push changed rows, beats, markers or jobs. Do not rescan logs or the library to refresh a view; their size is unrelated to the change.
- Explicit work: bound source lookups, document reads, captures and workspace comparisons. Index the open document, not the library. Limit full legacy discovery to cancellable conversion runs.

## Tests

Use Node tests for schemas, replay, grants and lifecycle races. Use engine SVG fixtures for layout changes and `pnpm --dir packages/reader test:edge` for selection geometry. Browser rendering and host persistence need separate checks.

The [lab Topic scenario](../packages/lab/src/scenarios/topics.ts) exercises both host adaptations through a packed install. It checks source files, a real model turn, restart, deletion and idle traffic. For feature changes, also exercise the affected UI with a real model in the isolated lab.
