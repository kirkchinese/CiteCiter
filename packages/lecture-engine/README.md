# @citeciter/lecture-engine

A time-driven blackboard lecture engine: a model writes a lecture as beats (what is said plus what is written or drawn while saying it), and the engine validates, lays out, times, compiles and plays it like a teacher at a chalkboard. It has no DSH or Cordis dependency and runs in Node, browsers and workers.

## Pipeline

`acceptBeat` validates one beat (shape, one content key, references, cues, TeX, expressions, SVG subset, geometry), places its elements, schedules its actions from the narration and returns the next state plus a pinned resolution (`ResolvedBeat`). `timeScene` lays beats out in time, `frameAt(t)` samples a pure frame, `displayList` turns it into backend-neutral drawing commands, and the canvas or SVG backend draws them. The same chain runs for a complete call (`acceptCall`), for a streamed call (`BeatStreamScanner` + `LiveCall`) and for replay from a log (`LectureProjection` with pinned meta), so replay equals what was played.

## Protocol

`board_lecture` takes `{ scene?, replaceFrom?, beats[] }`; a beat is `{ id?, say?, do?, pause?, then?, chapter? }`. `say` carries `[[cue]]` marks; actions start at a cue (`at`), with the previous action (`with`) or after it. Actions: `write`, `draw`, `show`, `mark`, `arrow`, `point`, `focus`, `move`, `morph`, `erase`, `camera`, `set`, `trace`, `wait`. Elements: `text` (with `**bold**` and `$TeX$`), `math` (`\part{name}{…}` targets), `list`, `code`, `table`, `shape`, `axes`, `plot`, `geo` (constructions solved by the engine), `svg` (safe subset), `image` (`{asset}` or `{citation}` through a resolver) and `group`. The board is 1600×900 units per panel with a 16×9 grid of 100-unit cells; placement uses regions (`in`), `cells`, `pos`, `below`/`above`/`rightOf`/`leftOf` and `near`, followed by deterministic repair with warnings. `boardLectureParameters()` and `boardInspectParameters()` return the model-visible schemas in the DSH tool dialect; `BOARD_LECTURE_DESCRIPTION`, `BOARD_INSPECT_DESCRIPTION` and `LECTURE_PROMPT_SECTION` hold the model-facing text.

## Timing

Timing model v1 derives narration time from the text (CJK character 250 ms, Latin word 380 ms, digit 180 ms, short pause 220 ms, sentence end 420 ms, line break 500 ms). Actions have natural durations scaled by `speed` or an explicit `dur`; a beat lasts max(narration, actions) plus its pause. Audio narration replaces a beat's narration length and cue times through `retimeBeat`; action durations stay pinned. Addresses `b4`, `b4:start`, `b4:2`, `b4:50%` and `end` resolve with `resolveAddress`.

## Rendering

`./render-canvas` draws display lists with a chalk look (seeded double strokes and a fixed grain mask), write-on by glyph sweep and path prefix, an eraser sweep and a cached static layer of settled elements. `./render-svg` produces the same frames as SVG strings. Math uses MathJax 4 with the TeX font (`./math`, outlines through liteDOM); Latin text uses the bundled Patrick Hand font (SIL OFL 1.1, `assets/fonts/OFL-PatrickHand.txt`) with a metrics table, CJK text uses system Kai/sans fonts centered in 1 em cells, so layout never depends on the installed fonts.

## Playback

`./worker` starts the render host in a Blob-URL module worker with an OffscreenCanvas (`dist/lecture-worker.js`, built by `pnpm build:worker`) and falls back to the main thread. `./player` owns the clock, play, pause, seek, step and rate, holds at `wait` and `check` beats and at the end of a lecture still being written, schedules optional narration through a `NarrationSource`, and publishes snapshots at most ten times a second. Paused, ended or hidden stages run no animation frames and no timers. Reduced motion keeps beats advancing and turns reveals into short fades, moves into cuts and the pointer into a static marker. `./react` offers `LectureStage` and `useLecturePlayer` for React 19 hosts.

## Projection and migration

`LectureProjection` folds committed calls in log order and replays each with its pinned `LectureCallMeta`; missing or invalid meta is recomputed and the scene is marked. `inspect` writes the deterministic self-check report. `convertLegacyBoard` turns v4 `blackboard_apply` batches into a read-only legacy scene. `toLectureDocument` and `fromLectureDocument` exchange lectures with other apps.

## Development

`pnpm typecheck`, `pnpm test` (Node type stripping; golden frame hashes in `tests/golden/frames.json`, refresh with `UPDATE_GOLDEN=1`), `pnpm build:worker`, `pnpm build:fonts` (regenerates the font tables) and `pnpm demo` (Vite demo with four sample lectures).

## Limits

Morph matches glyphs by character only; tables cannot grow in place (erase and rewrite); CJK handwriting uses system fonts, not stroke-order data; images need a host resolver; projected 3D and a `scene3d` element are not implemented.
