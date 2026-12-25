// A loaded Subtitle track: its file, its style, its timing and the Cues that are
// active now (ARCH-14, SUB-27).
import { createValue, read, type Observable } from "../observable.ts";
import type { Playback } from "../player-engine.ts";
import { createCueIndex } from "./cue-index.ts";
import { cueSeekTarget, type CueMove } from "./cue-navigation.ts";
import type { ChosenEncoding } from "./decoding.ts";
import {
  DEFAULT_FRAME_RATES,
  type FrameRate,
  type FrameRateCorrection,
  type FrameRateSide,
} from "./frame-rate.ts";
import type { Cue } from "./model.ts";
import type { TrackProblem, TrackReading } from "./reading.ts";
import { toTrackTiming } from "./timing.ts";

/** A Subtitle track as the UI sees it; the same one for as long as it is loaded. */
export interface SubtitleTrack {
  readonly fileName: string;
  /** In model order; it changes only when other Cues become active (SUB-27). */
  readonly activeCues: Observable<readonly Cue[]>;
  /** Whether it is shown; a hidden track stays loaded and current (SUB-34). */
  readonly visible: Observable<boolean>;
  /** The style belongs to the track, not to its Cues (ARCH-14). */
  readonly fontSizePercent: Observable<number>;
  /** How its file is read as text, and what chose that (SUB-5). */
  readonly encoding: Observable<ChosenEncoding>;
  /** What is wrong with its text now, for the marks on its row (ERR-4). */
  readonly problems: Observable<readonly TrackProblem[]>;
  /** The frame rates picked for its Frame rate correction (SUB-28). */
  readonly frameRates: Observable<FrameRateCorrection>;
  /** Its Subtitle offset in video time; positive shows Cues later (SUB-31). */
  readonly offsetMs: Observable<number>;
}

/** A Subtitle track as its owner sees it. */
export interface SubtitleTrackController {
  readonly track: SubtitleTrack;
  /** Shows another reading of the same file from now on (SUB-6). */
  setReading(reading: TrackReading): void;
  /** Hides a shown track and shows a hidden one. */
  toggleVisible(): void;
  /** Changes the font size of the track. */
  setFontSize(percent: number): void;
  /** Picks one frame rate of the correction; null unsets it. */
  setFrameRate(side: FrameRateSide, fps: FrameRate | null): void;
  /** Shifts every Cue by `offsetMs` of video time. */
  setOffset(offsetMs: number): void;
  /**
   * The video time a move among its Cues seeks to from where the video is; null
   * when the move does nothing (PLAY-7).
   */
  cueTarget(move: CueMove): number | null;
  /** Stops following the playback and leaves no Cue active. */
  close(): void;
}

/** Whether both lists hold the same Cues, by identity, in the same order. */
const sameCues = (one: readonly Cue[], other: readonly Cue[]) =>
  one.length === other.length && one.every((cue, i) => cue === other[i]);

/** A track that shows `reading` of its file over `playback`. */
export function createSubtitleTrack({
  fileName,
  reading,
  fontSizePercent: initialFontSizePercent,
  visible: initialVisible = true,
  frameRates: initialFrameRates = DEFAULT_FRAME_RATES,
  offsetMs: initialOffsetMs = 0,
  playback,
}: {
  fileName: string;
  reading: TrackReading;
  /** The one it starts with. */
  fontSizePercent: number;
  /** What it starts with: shown, and with the times of its file. */
  visible?: boolean;
  frameRates?: FrameRateCorrection;
  offsetMs?: number;
  playback: Observable<Playback>;
}): SubtitleTrackController {
  let cues = reading.cues;
  let index = createCueIndex(cues);
  const encoding = createValue(reading.encoding);
  const problems = createValue(reading.problems);
  const activeCues = createValue<readonly Cue[]>([]);
  const visible = createValue(initialVisible);
  const frameRates = createValue(initialFrameRates);
  const offsetMs = createValue(initialOffsetMs);
  const fontSizePercent = createValue(initialFontSizePercent);
  /** The mapping of its times as picked now. */
  const timing = () => toTrackTiming(frameRates.get(), offsetMs.get());
  /** Makes the list right for the time of the video. */
  const update = ({ timeMs }: Playback) => {
    const next = index.activeAt(timeMs, timing());
    // The same Cues are the same list: the array held stays, and nobody is told.
    if (!sameCues(activeCues.get(), next)) activeCues.set(next);
  };
  // subscribe calls back at once, so the list is right from the start.
  const unsubscribe = playback.subscribe(update);
  return {
    track: {
      fileName,
      activeCues,
      visible,
      fontSizePercent,
      encoding,
      problems,
      frameRates,
      offsetMs,
    },
    setReading(next) {
      cues = next.cues;
      index = createCueIndex(cues);
      encoding.set(next.encoding);
      problems.set(next.problems);
      update(read(playback));
    },
    toggleVisible() {
      visible.set(!visible.get());
    },
    setFontSize(percent) {
      fontSizePercent.set(percent);
    },
    setFrameRate(side, fps) {
      // A copy with the same content would be told as a change.
      if (frameRates.get()[side] === fps) return;
      frameRates.set({ ...frameRates.get(), [side]: fps });
      update(read(playback));
    },
    setOffset(next) {
      offsetMs.set(next);
      update(read(playback));
    },
    cueTarget(move) {
      const { timeMs, durationMs } = read(playback);
      return cueSeekTarget(move, cues, timing(), timeMs, durationMs);
    },
    close() {
      unsubscribe();
      activeCues.set([]);
    },
  };
}
