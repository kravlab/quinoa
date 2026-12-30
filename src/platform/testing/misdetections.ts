// The expected results of QA-23 for the short SRT fixtures: where the automatic
// choice is known to be wrong. A change in either direction fails the test, and
// is taken over into this table only on purpose.
import type { Encoding } from "../../core/subtitles/encodings.ts";

/** The file name of a fixture to the encoding wrongly chosen for it. */
export const MISDETECTIONS: Readonly<Record<string, Encoding>> = {};
