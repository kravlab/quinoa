// The registry of subtitle formats, one module per format (ARCH-13).
import type { ParsedSubtitles } from "./model.ts";
import { srt } from "./srt/srt.ts";

/** A subtitle format: how its files are recognized and read. */
export interface SubtitleFormat {
  readonly id: string;
  matchesName(name: string): boolean;
  matchesContent(text: string): boolean;
  /** Turns decoded text, without a byte order mark, into the model. */
  parse(text: string): ParsedSubtitles;
}

/**
 * Typing the entries here, not in their modules, checks each format against
 * the interface without a module importing this one back.
 */
export const SUBTITLE_FORMATS: readonly SubtitleFormat[] = [srt];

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
