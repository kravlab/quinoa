// What a subtitle file gives when its bytes are read in one encoding, which can
// be done again in another (SUB-6).
import type { Report } from "../codes.ts";
import type { ChosenEncoding, DecodedSubtitles } from "./decoding.ts";
import type { SubtitleFormat } from "./formats.ts";
import type { Cue } from "./model.ts";
import type { TrackNumber } from "./track-number.ts";

/** What can be wrong with the text of a loaded track (SUB-7, SUB-14, SUB-18). */
export type TrackProblem = Extract<
  Report,
  { code: "sub.wrong-encoding" | "sub.unparsable" | "sub.partly-skipped" }
>;

/** What a Subtitle track is made of, however it is read. */
export interface TrackSource {
  /** The place it is loaded into, which its problems name. */
  readonly track: TrackNumber;
  readonly fileName: string;
  /** The content of the file, kept to be decoded again (SUB-6). */
  readonly bytes: Uint8Array;
  /** Recognized on loading; another encoding keeps it (SUB-44). */
  readonly format: SubtitleFormat;
}

/** What a Subtitle track shows of its source. */
export interface TrackReading {
  readonly encoding: ChosenEncoding;
  /** In model order. */
  readonly cues: readonly Cue[];
  /** A wrong encoding may come together with one of the others. */
  readonly problems: readonly TrackProblem[];
}

/** Parses `decoded`, which was made of the bytes of `source`. */
export function readSource(
  { track, fileName: file, format }: TrackSource,
  decoded: DecodedSubtitles,
): TrackReading {
  const { cues, skipped } = format.parse(decoded.text);
  const problems: TrackProblem[] = [];
  if (decoded.hasReplacement) {
    problems.push({ code: "sub.wrong-encoding", params: { track, file } });
  }
  if (cues.length === 0) {
    // The track stays, empty, with its bytes, to be read as another encoding.
    problems.push({ code: "sub.unparsable", params: { track, file } });
  } else if (skipped) {
    problems.push({
      code: "sub.partly-skipped",
      params: { track, file, ...skipped },
    });
  }
  const { encoding, chosenBy } = decoded;
  return { encoding: { encoding, chosenBy }, cues, problems };
}
