// What core says about a change just made, for the UI to show for a while
// (SUB-37, SUB-42): typed codes with parameters and no text (ARCH-8). None of
// them is a Notice, so they have no level (ERR-1).
import type { AudioTrackName } from "./audio/audio-track.ts";
import type { FrameRateCorrection } from "./subtitles/frame-rate.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";

/** The parameters of each code; the UI builds the sentence from them. */
export interface FeedbackParams {
  "sub.offset-changed": {
    readonly track: TrackNumber;
    readonly offsetMs: number;
  };
  /** Both frame rates as they are now; null is "Not set" (SUB-28). */
  "sub.frame-rate-changed": {
    readonly track: TrackNumber;
  } & FrameRateCorrection;
  /** The Audio track that is heard from now on. */
  "play.audio-track-changed": AudioTrackName;
}

/** One message, with the parameters that belong to its code. */
export type Feedback = {
  [Code in keyof FeedbackParams]: {
    readonly code: Code;
    readonly params: FeedbackParams[Code];
  };
}[keyof FeedbackParams];
