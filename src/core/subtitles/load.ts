// How a picked subtitle file becomes the content of a Subtitle track.
import type { PickedFile } from "../file-access.ts";
import type { Reporter } from "../reporter.ts";
import type { TextDecoding } from "../text-decoding.ts";
import { decodeSubtitles, type DecodedSubtitles } from "./decoding.ts";
import { findFormat } from "./formats.ts";
import type { Cue } from "./model.ts";

/** What a Subtitle track is made of. */
export interface LoadedSubtitles {
  /** The content of the file, kept to be decoded again (SUB-6). */
  readonly bytes: Uint8Array;
  readonly decoded: DecodedSubtitles;
  /** In model order. */
  readonly cues: readonly Cue[];
}

/** A larger subtitle file is rejected unread (SUB-10). */
export const MAX_SUBTITLE_BYTES = 10 * 1024 * 1024;

/**
 * Reads, decodes and parses `file`, and reports what is wrong with it. Null when
 * there is nothing to make a track of (SUB-12), and also when `signal` fired
 * during the read: then nobody waits for the file, and nothing is reported.
 */
export async function loadSubtitles(
  file: PickedFile,
  {
    textDecoding,
    reporter,
    signal,
  }: { textDecoding: TextDecoding; reporter: Reporter; signal: AbortSignal },
): Promise<LoadedSubtitles | null> {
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
  const decoded = decodeSubtitles(bytes, textDecoding);
  const format = findFormat(file.name, decoded.text);
  if (!format) {
    reporter.report({ code: "sub.format-not-recognized", params });
    return null;
  }
  const { cues, skipped } = format.parse(decoded.text);
  if (cues.length === 0) {
    // The track stays, empty, with its bytes, to be read as another encoding.
    reporter.report({ code: "sub.unparsable", params });
  } else if (skipped) {
    reporter.report({
      code: "sub.partly-skipped",
      params: { ...params, ...skipped },
    });
  }
  return { bytes, decoded, cues };
}
