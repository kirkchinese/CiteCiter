/**
 * Lecture engine public entry: protocol, validation, layout, timing, compilation, frame sampling, display lists,
 * reports, the beat stream scanner, the Topic-log projection and the legacy v4 converter. No DSH or Cordis
 * dependency; runs in Node, browsers and workers.
 */
export { LECTURE_ENGINE_VERSION, ENGINE_ID } from './version.ts'
export type * from './protocol/types.ts'
export type * from './code/types.ts'
export { TOKEN_CLASSES } from './code/types.ts'
export { CodeCall, acceptCodeCall } from './code/call.ts'
export { codeOutline } from './code/outline.ts'
export { codeLectureParameters, CODE_LECTURE_DESCRIPTION } from './code/tool.ts'
export { LIMITS, ID_PATTERN } from './protocol/limits.ts'
export { beatSchema, sceneSchema, elementSchema, actionSchema, inspectArgsSchema, parseBeat, parseScene, parseInspectArgs } from './protocol/schema.ts'
export { boardLectureParameters, boardInspectParameters, type DshParameterSchema, type DshValueSchema } from './protocol/tool-schemas.ts'
export { BOARD_LECTURE_DESCRIPTION, BOARD_INSPECT_DESCRIPTION, LECTURE_PROMPT_SECTION } from './protocol/guidance.ts'

export type { BeatModel, ElementKind, ElementModel, FrameItem, FrameState, Glyph, GlyphRun, Ink, InkColor, Narration, SceneModel, Track } from './engine/model.ts'
export { EMPTY_LECTURE, sceneModel, type EngineOptions, type ImageResolver, type LectureState, type LiveElement, type SceneState } from './engine/state.ts'
export { acceptBeat, startScene, truncateScene, type BeatOutcome, type BeatAccepted, type BeatRejected } from './engine/accept.ts'
export { LiveCall, acceptCall, renderCallResult, argsBytes, type CallOutcome, type Rejection } from './engine/call.ts'
export { timeScene, retimeBeat, canonicalTiming, beatAt, resolveAddress, type TimedScene } from './engine/timeline.ts'
export { frameAt, paramsAt, cameraAt, type FrameOptions, type Motion } from './engine/frame.ts'
export { displayList, revealFront, type DisplayList, type DrawOp, type ElementOp } from './engine/display.ts'
export { CHALK_THEME, WHITE_THEME, THEMES, FONT_SIZES, STROKE_WIDTHS, inkCss, type Theme } from './engine/style.ts'
export { describeMoment, inspect, momentTime, type InspectReport } from './engine/report.ts'
export { BeatStreamScanner, type ScanEvent } from './stream/scanner.ts'
export { LectureProjection, type ProjectedCall, type ProjectionSnapshot } from './projection/fold.ts'
export { checkMeta } from './projection/meta.ts'
export { convertLegacyBoard, type LegacyBoardCall } from './legacy/v4.ts'
export { toLectureDocument, fromLectureDocument } from './projection/document.ts'
export { appendLegacyBatch } from './legacy/v4.ts'

export { textMathProvider, plainMath, type MathGlyph, type MathLayout, type MathProvider } from './math/provider.ts'
export { parseRich } from './text/typeset.ts'
export { parseNarration, narrationTiming, TIMING_VERSION } from './timing/narration.ts'
export { scheduleBeat, SPEED_FACTOR } from './timing/schedule.ts'
export { BOARD_W, BOARD_H, CELL, TEMPLATES, parseCells, cellRange, cellLabel, panelRect } from './layout/grid.ts'
export { compileExpression } from './util/expr.ts'
