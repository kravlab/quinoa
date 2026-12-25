// The registry of subtitle formats, one module per format (ARCH-13).
import type { ParsedSubtitles } from "./model.ts";
import { srt } from "./srt/srt.ts";

/** The id of a format. A Video state stores it, so an id is never renamed. */
export type SubtitleFormatId = "srt";

/** A subtitle format: how its files are recognized and read. */
export interface SubtitleFormat {
  readonly id: SubtitleFormatId;
  /** Whether a file of this name is one of this format (SUB-9). */
  matchesName(name: string): boolean;
  /** Whether decoded text reads as this format, whatever its name (SUB-9). */
  matchesContent(text: string): boolean;
  /** Turns decoded text, without a byte order mark, into the model. */
  parse(text: string): ParsedSubtitles;
}

/**
 * Typing the entries here, not in their modules, checks each format against
 * the interface without a module importing this one back.
 */
const FORMATS_BY_ID: Readonly<Record<SubtitleFormatId, SubtitleFormat>> = {
  srt,
};

/** Every format, in the order `findFormat` asks them. */
export const SUBTITLE_FORMATS: readonly SubtitleFormat[] =
  Object.values(FORMATS_BY_ID);

/** The format a stored track was read with (STORE-7). */
export function formatOf(id: SubtitleFormatId): SubtitleFormat {
  return FORMATS_BY_ID[id];
}

/**
 * The format of a file, or null when none takes it: one that matches the name
 * wins over one that matches the content (SUB-9).
 */
export function findFormat(name: string, text: string): SubtitleFormat | null {
  return (
    SUBTITLE_FORMATS.find((format) => format.matchesName(name)) ??
    SUBTITLE_FORMATS.find((format) => format.matchesContent(text)) ??
    null
  );
}
