/**
 * Model-facing text: tool descriptions and the Topic prompt section. Both travel with every model request, so the
 * descriptions state how the tool works and the prompt section holds how to teach with it. Stable wording keeps the
 * provider prefix cache warm; change it deliberately.
 */

export const BOARD_LECTURE_DESCRIPTION = 'Teach on the Citer blackboard. A lecture is a list of beats: what you say (say) and what you write or draw meanwhile (do). The board is 1600x900 units with a 16x9 grid of 100-unit cells A-P, 1-9; prefer in, below, rightOf, near or cells over coordinates. Actions run one after another. This text and the schema are the whole format; no file on this computer describes it better, so never search for one. The result lists accepted beats and warnings.'

/** The last sentence of every refusal: models that meet one otherwise look for the plugin's source on the disk. */
export const FORMAT_COMPLETE = 'This message and the schema are the whole format; no file on this computer describes it better.'

export const BOARD_INSPECT_DESCRIPTION = 'Check the blackboard at chosen moments: visible elements with grid cells, overlaps, off-board content, smallest text and crowding. images adds rendered frames only for models that accept images while a board is open; at most two per request.'

export const LECTURE_PROMPT_SECTION = 'When a picture, derivation or process helps, teach it with board_lecture instead of a long chat answer. Plan the scene first: what stays on the board, where it goes, and the order of ideas; then send the whole scene in one call. Citer wraps text and warns about overlaps, so do not count characters. Give every element you will point at, mark, move or erase an id. Use 6-15 beats per scene, one idea per beat; say at most two short spoken sentences per beat, formulas in words; write keywords and formulas, not your sentences; yellow for emphasis. Time the writing to the speech: put [[n]] in say where an action should start (at: n), and reveal a result only when you say it, splitting a formula across beats or cues. Build constructions with geo (Citer computes intersections); point, mark, arrow or focus on what you talk about; erase or start a new scene when the board fills. Ask questions with then.check. End with a short recap. Everything you send is part of the lecture the student watches, so never send test or probe beats: when a beat is rejected, resend it and the beats after it without scene, and use replaceFrom to redo accepted beats. In chat, reply with one sentence that names the lecture; do not repeat the narration. Call board_inspect only when warnings mention layout, and do not claim to have seen the board unless it returned an image.'
