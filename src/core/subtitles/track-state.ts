// What a Video state remembers about one Subtitle track (STORE-4).
import type { Encoding } from "./encodings.ts";
import type { SubtitleFormatId } from "./formats.ts";
import type { FrameRateCorrection } from "./frame-rate.ts";

/**
 * All that is needed to build the track again without its file (STORE-7). Its
 * place, Track 1 or Track 2, is where the Video state holds it.
 */
export interface TrackState {
  readonly fileName: string;
  /** The file as it was picked: it is decoded and parsed again (SUB-11). */
  readonly bytes: Uint8Array;
  /** How it was read, so that the track never changes its format later. */
  readonly format: SubtitleFormatId;
  readonly frameRates: FrameRateCorrection;
  /** The Subtitle offset in video time; positive shows Cues later (SUB-31). */
  readonly offsetMs: number;
  readonly fontSizePercent: number;
  /** The one chosen by hand; null for the automatic choice (SUB-5). */
  readonly encoding: Encoding | null;
  readonly visible: boolean;
}
