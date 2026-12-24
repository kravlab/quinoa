// A loaded Subtitle track: its file, its style and the Cues that are active now
// (ARCH-14, SUB-27).
import { createValue, read, type Observable } from "../observable.ts";
import type { Playback } from "../player-engine.ts";
import { createCueIndex } from "./cue-index.ts";
import type { ChosenEncoding } from "./decoding.ts";
import type { Cue } from "./model.ts";
import type { TrackProblem, TrackReading } from "./reading.ts";
import { DEFAULT_TIMING } from "./timing.ts";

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
  playback,
}: {
  fileName: string;
  reading: TrackReading;
  /** The one it starts with. */
  fontSizePercent: number;
  playback: Observable<Playback>;
}): SubtitleTrackController {
  let index = createCueIndex(reading.cues);
  const encoding = createValue(reading.encoding);
  const problems = createValue(reading.problems);
  const activeCues = createValue<readonly Cue[]>([]);
  const visible = createValue(true);
  const fontSizePercent = createValue(initialFontSizePercent);
  /** Makes the list right for the time of the video. */
  const update = ({ timeMs }: Playback) => {
    const next = index.activeAt(timeMs, DEFAULT_TIMING);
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
    },
    setReading(next) {
      index = createCueIndex(next.cues);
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
    close() {
      unsubscribe();
      activeCues.set([]);
    },
  };
}
