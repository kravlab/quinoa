// How a picked subtitle file becomes the content of a Subtitle track.
import type { PickedFile } from "../file-access.ts";
import type { Reporter } from "../reporter.ts";
import { decodeSubtitles, type SubtitleDecoding } from "./decoding.ts";
import { findFormat } from "./formats.ts";
import { readSource, type TrackReading, type TrackSource } from "./reading.ts";
import type { TrackNumber } from "./track-number.ts";

/** A larger subtitle file is rejected unread (SUB-10). */
export const MAX_SUBTITLE_BYTES = 10 * 1024 * 1024;

/**
 * Reads `file` for the place `track` and decodes it in the encoding chosen
 * automatically. When there is nothing to make a track of, it reports why and
 * gives null (SUB-12). It also gives null when `signal` fired during the read:
 * then nobody waits for the file, and nothing is reported. What is wrong with
 * the text is not reported but part of the reading.
 */
export async function loadTrackSource(
  file: PickedFile,
  {
    track,
    subtitleDecoding,
    reporter,
    signal,
  }: {
    track: TrackNumber;
    subtitleDecoding: SubtitleDecoding;
    reporter: Reporter;
    signal: AbortSignal;
  },
): Promise<{
  readonly source: TrackSource;
  readonly reading: TrackReading;
} | null> {
  const params = { file: file.name };
  if (file.size > MAX_SUBTITLE_BYTES) {
    reporter.report({ code: "sub.too-large", params });
    return null;
  }
  let bytes: Uint8Array;
  try {
    bytes = await file.read(0, file.size);
  } catch (cause) {
    if (!signal.aborted) {
      reporter.report({ code: "sub.file-not-readable", params }, cause);
    }
    return null;
  }
  if (signal.aborted) return null;
  const decoded = decodeSubtitles(bytes, subtitleDecoding);
  const format = findFormat(file.name, decoded.text);
  if (!format) {
    reporter.report({ code: "sub.format-not-recognized", params });
    return null;
  }
  const source = { track, fileName: file.name, bytes, format };
  return { source, reading: readSource(source, decoded) };
}
