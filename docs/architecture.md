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
    paper.json                        accepted PDF marks or paper/code pairs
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
      revisions/<digest>/             source.bin, parser metadata and derived index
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
4. The client retains the session and [embeds the host conversation](../packages/citeciter/src/client/topic/topic-tab.tsx). DSH follows the session for messages, approvals and composer state. Citer does not stream a second transcript.
5. Closing the stream releases its lease. An open lecture stream or a running turn can keep the Topic resident. After the last release, the default grace period is zero. Disposal closes the agent and releases feature state.

The [persistence mount](../packages/citeciter/src/host/persistence.ts) isolates only `sessionPersistence`. The host still supplies the agent runtime, session store and state services.

[TopicSessionData](../packages/citeciter/src/host/topic-session-data.ts) binds state reads to the host and writes through one private JSONL handle. It refuses host forks because those would write to the host's session root.

## Requests and evidence

[Agent composition](../packages/citeciter/src/host/composition.ts) installs a tutor prompt and an allowlist, not the source agent's entire preset. The [source reader](../packages/citeciter/src/host/source-reader.ts) returns bounded windows from that source only.

A manual send or a configured direct-send preset admits an ordinary message. The pre-step listener matches its quotes and appends an [evidence notice](../packages/citeciter/src/host/evidence.ts) to the Topic. Unmatched text stays unverified.

Explicit lecture and paper requests create [scoped Topics](../packages/citeciter/src/host/topics.ts) with assets prepared before submission. All start read-only. Code lectures can read the source and files. PDF runs cannot read the source; only code comparisons get workspace search and read tools.

Starters and [follow-ups](../packages/citeciter/src/client/topic/follow-ups.tsx) append to drafts. Sending back quotes the Topic in the source composer, not its log. [Source links](../packages/citeciter/src/client/entry/source-links.ts) use host history and Citer's actions.

[Teacher mode](../packages/citeciter/src/host/teacher/feed.ts) watches new source events while the [review control](../packages/citeciter/src/client/teacher/index.tsx) is active. Bounded local rules produce markers. Accepting one adds a quote and question to the draft.

## Workspace snapshots

When enabled, the [workspace check](../packages/citeciter/src/host/workspace/feature.ts) runs on each ordinary Topic submission. A two-second deadline protects message delivery. The first successful local Git check establishes that Topic's baseline.

Each [snapshot](../packages/citeciter/src/host/workspace/snapshot.ts) records HEAD and a bounded overlay of changed, non-ignored paths. Git operations leave the repository untouched. Topics share a per-root pool with independent cursors. Deleting the last owner removes the pool.

The [report](../packages/citeciter/src/host/workspace/changes.ts) combines net changes with available DSH turn summaries and Topic edit evidence. A logged notice carries file metadata or bounded patches. The read-only `workspace_changes` tool accepts only paths from that turn's report.

## Profile and Obsidian

The [store](../packages/citeciter/src/host/profile/store.ts) keeps dated learning points. Local [retrieval](../packages/citeciter/src/host/profile/recall.ts) matches them to user messages. Updates require a user-started turn and an enabled profile setting.

Optional [project memory](../packages/citeciter/src/host/profile/memory.ts) reads only matching user and feedback notes from the source project. Its excerpts share the recall budget. The Topic log records what the model received.

Preference and vault changes reach resident Topics as logged notices on the next submission. Board answers wait for a submission in their own Topic. Acknowledgement follows the committed notice, so a failed send cannot silently discard an answer. Deletion clears pending answers.

The [vault adapter](../packages/citeciter/src/host/profile/vault.ts) supplies the selected path to the prompt, not a copy of the vault. Topic file tools search and read notes. Their mutation guard protects the vault and profile directories, not the entire host filesystem.

An explicit [export](../packages/citeciter/src/host/notes/saves.ts) combines lectures, answers and chat without a model call. The browser renders end frames. The [writer](../packages/citeciter/src/host/notes/write.ts) creates images before Markdown and never replaces files.

## Blackboard

1. The model calls `board_lecture`. While arguments arrive, the [live tap](../packages/citeciter/src/host/board/feature.ts) passes deltas to the [scanner](../packages/lecture-engine/src/stream/scanner.ts).
2. The [lecture](../packages/citeciter/src/host/board/lecture.ts) streams accepted beats provisionally. On commit, the [projection](../packages/lecture-engine/src/projection/fold.ts) pairs arguments with result metadata. An abort drops the provisional beats.
3. The [board session](../packages/citeciter/src/client/board/session.ts) feeds the player. The rendering worker draws to OffscreenCanvas, with an inline fallback. The player coordinates captions, controls and optional [speech](../packages/citeciter/src/host/board/speech.ts).
4. `board_inspect` reports layout and timing. For image-capable models an open board can return requested frames through the same stream and a capture reply.

The [board page](../packages/citeciter/src/client/board/board-page.tsx) fits the canvas around controls and questions. The outline seeks by beat. A per-window bookmark restores a paused position; explicit playback from a lecture card starts at that call instead.

The host authorizes one speaker per Topic. A connected board can request a transfer with `claimVoice`. The lecture stream carries the initial speaker state and changes. Closing the speaker's last stream releases ownership.

When hidden, narrated playback keeps its clock without drawing. Silent playback pauses and resumes on return unless the user paused it. A question countdown stops on hover, focus or a hidden silent board. Answers go to the profile store without calling the model.

## Code lectures

The [entry](../packages/citeciter/src/client/entry/change-row.tsx) requests one turn's comparison on demand. If DSH lost it, [reconstruction](../packages/citeciter/src/host/code/log-set.ts) uses recorded file operations, not shell activity. The host freezes checked files or hunks in the Topic.

The [resolver](../packages/citeciter/src/host/code/source.ts) checks lines, quotes and affected symbols. The [compiler](../packages/lecture-engine/src/code/call.ts) puts board beats and editor positions on one timeline. Replay uses pinned results, not live files.

## Second-screen player

A click opens a [loopback listener](../packages/citeciter/src/host/board/screen.ts) for one Topic on a random port. The [browser player](../packages/citeciter/src/client/board/screen.tsx) exchanges a single-use ticket for a viewer session. It receives no DSH credentials or transcript.

The page follows updates under its own lease. It can fetch only published lecture file keys and claim enabled narration, not submit answers. Replacement or revocation ends the view immediately. A disconnect releases the speaker and starts a short reconnect deadline.

## Reader

1. The [library](../packages/citeciter/src/host/reader/library.ts) stages uploads before publishing an immutable revision. A [workspace view](../packages/citeciter/src/host/reader/views.ts) checks the file version before saving a copy.
2. The [scheduler](../packages/citeciter/src/host/reader/scheduler.ts) prioritizes foreground reads over indexing. PDF.js extracts page shards in an isolated process. The browser requests byte ranges by handle. Markdown and text use [source-mapped blocks](../packages/reader/src/flow.ts).
3. The host [validates anchors](../packages/reader/src/anchor.ts) before preparing a receipt. Only a matching committed human quote and evidence notice establish [access](../packages/citeciter/src/host/reader/evidence.ts). A filename or draft cannot grant it.
4. [Reader tools](../packages/citeciter/src/host/reader/tools.ts) share a turn budget. Ask permits selected pages or blocks; Quote permits no expansion. Valid citation IDs in answers resolve to saved anchors, not model-supplied paths.

The [glyph check](../packages/reader/src/glyphs.ts) compares suspicious PDF characters with drawing commands. It corrects only unambiguous minus and inequality signs. Uncertain mappings stay flagged, preserving offsets for existing selections.

Each [run](../packages/citeciter/src/host/paper/run.ts) binds a revision and authorized pages. Selections grant only pages touched by validated anchors. Committed results update a [mark set](../packages/citeciter/src/host/paper/sets.ts) removed with its Topic. Only mounted pages draw marks.

For a [code comparison](../packages/citeciter/src/host/paper/code.ts), the chosen folder guides search rather than restricting access. The host resolves actual source lines and derives searched files from tool results. Matching a passage to code remains a model judgement.

## Conversion

The Topic list checks conversion state. When needed, a once-per-host probe looks for legacy directory markers without opening transcripts. Only an explicit start or retry triggers full [discovery](../packages/citeciter/src/host/migration/discover.ts).

[Conversion](../packages/citeciter/src/host/migration/migration.ts) records each copy and marks a finished pass complete even with unresolved items. Settings expose diagnostics and retries. Receipts prevent duplicate imports. Stopping closes the stream without completing the pass.

The [legacy board adapter](../packages/lecture-engine/src/legacy/v4.ts) interprets earlier drawing calls on replay.

## Runtime cost

- Idle: no polling, periodic calls, timers or animation frames. A nonzero residency override schedules one release deadline, not a recurring refresh.
- Open: a catalog load reads metadata. A cold restore folds that Topic's log once. A new [Topic feed](../packages/citeciter/src/client/topic-feed.ts) gets a baseline for one source.
- Steady state: O(delta) per update. Fold appended events and push changed rows, beats, markers or jobs. Do not rescan logs or the library to refresh a view; their size is unrelated to the change.
- Explicit work: bound source lookups, document reads, captures and workspace comparisons. Index the open document, not the library. Limit full legacy discovery to cancellable conversion runs.

## Tests

Use Node tests for schemas, replay, grants and lifecycle races. Use engine SVG fixtures for layout changes and `pnpm --dir packages/reader test:edge` for selection geometry. Browser rendering and host persistence need separate checks.

The [lab Topic scenario](../packages/lab/src/scenarios/topics.ts) exercises both host adaptations through a packed install. It checks source files, a real model turn, restart, deletion and idle traffic. For feature changes, also exercise the affected UI with a real model in the isolated lab.
