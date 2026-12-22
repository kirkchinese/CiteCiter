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

The plugin translates between DSH and the two independent libraries. The [build](../packages/citeciter/scripts/build.ts) bundles both libraries. The browser loads the board and reader views on demand.

## Storage

The [bundle patch](../packages/citeciter/cordis.patch.yml) sets the root. The tree shows ownership, not a list of files guaranteed to exist.

```text
$DSH_HOME/citeciter/v1/
  catalog/                            Topic records and deletion markers
  topics/<project>/<topic>/           isolated JSONL session logs
  assets/<topic>/                     Topic-local assets and recovery data
    reader/                           citation receipts and selected images
  receipts/deleted/                   completed Topic deletions
  library/
    staging/                          uploads and temporary workspace copies
    books/<id>/
      manifest.json                   edition and unit count
      state.json                      position and annotations
      revisions/<digest>/             source.bin, parser metadata and derived index
  migration/                          conversion receipts, quarantine reports and completion marker
```

The [catalog](../packages/citeciter/src/host/catalog.ts) publishes records atomically. Deletion marks the record, revokes leases, removes the Topic's log and assets, then leaves a receipt. Loading the catalog finishes interrupted deletions. DSH owns its projection caches.

## Topic lifetime

1. [Prepare](../packages/citeciter/src/host/topics.ts) resolves the source and target. A new Topic starts as a catalog record with a model choice and excerpt title. Preparing a quote does not send it.
2. The [tab resource](../packages/citeciter/src/client/topic-lease.ts) opens an `attach` stream. The first [lease](../packages/citeciter/src/host/residency.ts) creates or restores the agent with `createFromData`. Concurrent leases share that work.
3. `origin: 'side'` hides the Topic from ordinary navigation. `parentSession` identifies its source. A resident Topic remains visible to host session services; [exclusions](../packages/citeciter/src/host/exclusions.ts) cover log upload and session telemetry.
4. The client retains the session and [embeds the host conversation](../packages/citeciter/src/client/topic/topic-tab.tsx). DSH follows the session for messages, approvals and composer state. Citer does not stream a second transcript.
5. Closing the stream releases its lease. An open lecture stream or a running turn can keep the Topic resident. After the last release, the default grace period is zero. Disposal closes the agent and releases feature state.

The [persistence mount](../packages/citeciter/src/host/persistence.ts) isolates only `sessionPersistence`. The host still supplies the agent runtime, session store and state services.

[TopicSessionData](../packages/citeciter/src/host/topic-session-data.ts) binds state reads to the host and writes through one private JSONL handle. It refuses host forks because those would write to the host's session root.

## Requests and evidence

[Agent composition](../packages/citeciter/src/host/composition.ts) installs a tutor prompt and an allowlist, not the source agent's entire preset. The [source reader](../packages/citeciter/src/host/source-reader.ts) returns bounded windows from that source only.

A manual send or a configured direct-send preset admits a message. The pre-step listener matches its quotes and appends an [evidence notice](../packages/citeciter/src/host/evidence.ts) to the Topic. Unmatched text stays unverified. The source log is never the destination.

[Teacher mode](../packages/citeciter/src/host/teacher/feed.ts) watches new source events while the [review control](../packages/citeciter/src/client/teacher/index.tsx) is active. Bounded local rules produce markers. Accepting one adds a quote and question to the draft.

## Blackboard

1. The model calls `board_lecture`. While arguments arrive, the [live tap](../packages/citeciter/src/host/board/feature.ts) passes deltas to the [scanner](../packages/lecture-engine/src/stream/scanner.ts).
2. The [lecture](../packages/citeciter/src/host/board/lecture.ts) streams accepted beats provisionally. On commit, the [projection](../packages/lecture-engine/src/projection/fold.ts) pairs arguments with result metadata. An abort drops the provisional beats.
3. The [board session](../packages/citeciter/src/client/board/session.ts) feeds the player. The rendering worker draws to OffscreenCanvas, with an inline fallback. The player coordinates captions, controls and optional [speech](../packages/citeciter/src/host/board/speech.ts).
4. `board_inspect` reports layout and timing. For image-capable models an open board can return requested frames through the same stream and a capture reply.

## Reader

1. The [library](../packages/citeciter/src/host/reader/library.ts) stages uploads before publishing an immutable revision. A [workspace view](../packages/citeciter/src/host/reader/views.ts) checks the file version before saving a copy.
2. The [scheduler](../packages/citeciter/src/host/reader/scheduler.ts) prioritizes foreground reads over indexing. PDF.js extracts page shards in an isolated process. The browser requests byte ranges by handle. Markdown and text use [source-mapped blocks](../packages/reader/src/flow.ts).
3. The host [validates anchors](../packages/reader/src/anchor.ts) before preparing a receipt. Only a matching committed human quote and evidence notice establish [access](../packages/citeciter/src/host/reader/evidence.ts). A filename or draft cannot grant it.
4. [Reader tools](../packages/citeciter/src/host/reader/tools.ts) share a turn budget. Ask permits selected pages or blocks; Quote permits no expansion. Valid citation IDs in answers resolve to saved anchors, not model-supplied paths.

## Conversion

The home tab checks a completion marker. Only an explicit start triggers [discovery](../packages/citeciter/src/host/migration/discover.ts) across source-local and central legacy stores. [Conversion](../packages/citeciter/src/host/migration/migration.ts) publishes copies and records each success.

Stopping closes the stream. Receipts prevent duplicate imports, and conflicts produce quarantine reports rather than overwrites. The [legacy board adapter](../packages/lecture-engine/src/legacy/v4.ts) interprets earlier drawing calls on replay.

## Runtime cost

- Idle: no polling, periodic calls, timers or animation frames. A nonzero residency override schedules one release deadline, not a recurring refresh.
- Open: a catalog load reads metadata. A cold restore folds that Topic's log once. A new [Topic feed](../packages/citeciter/src/client/topic-feed.ts) gets a baseline for one source.
- Steady state: O(delta) per update. Fold appended events and push changed rows, beats, markers or jobs. Do not rescan logs or the library to refresh a view; their size is unrelated to the change.
- Explicit work: bound source lookups, document reads and captures. Index the open document, not the library. Conversion may enumerate legacy data only for its cancellable run.

## Tests

Use Node tests for schemas, replay, grants and lifecycle races. Use engine SVG fixtures for layout changes and `pnpm --dir packages/reader test:edge` for selection geometry. Browser rendering and host persistence need separate checks.

The [lab Topic scenario](../packages/lab/src/scenarios/topics.ts) exercises both host adaptations through a packed install. It checks source files, a real model turn, restart, deletion and idle traffic. For feature changes, also exercise the affected UI with a real model in the isolated lab.
