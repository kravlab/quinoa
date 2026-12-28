// Measures how long the bytes of an SRT take to become Cues (QA-19).
import type { PickedFile } from "../src/core/file-access.ts";
import { decodeSubtitles } from "../src/core/subtitles/decoding.ts";
import { findFormat } from "../src/core/subtitles/formats.ts";
import { readSource } from "../src/core/subtitles/reading.ts";
import { createCharsetDetector } from "../src/platform/charset-detector.ts";
import { createTextDecoding } from "../src/platform/text-decoding.ts";

/**
 * Decodes and parses `file` as the app does on loading a Subtitle track, `repeats`
 * times. Reading it from the disk is not measured. Rejects when anything is wrong
 * with the text or it has not just as many Cues as `cues`.
 */
export async function measureParses(
  file: PickedFile,
  { repeats, cues: expected }: { repeats: number; cues: number },
): Promise<number[]> {
  const bytes = await file.read(0, file.size);
  const decoding = {
    textDecoding: createTextDecoding(),
    charsetDetector: createCharsetDetector(),
  };
  return Array.from({ length: repeats }, () => {
    const start = performance.now();
    const decoded = decodeSubtitles(bytes, decoding);
    const format = findFormat(file.name, decoded.text);
    if (!format) throw new Error(`${file.name} is of no known format.`);
    const source = { track: 1, fileName: file.name, bytes, format } as const;
    const { cues, problems } = readSource(source, decoded);
    const time = performance.now() - start;
    if (problems.length > 0 || cues.length !== expected) {
      const codes = problems.map(({ code }) => code).join(", ") || "none";
      throw new Error(
        `The SRT gave ${cues.length} Cues, not ${expected}; problems: ${codes}`,
      );
    }
    return time;
  });
}
