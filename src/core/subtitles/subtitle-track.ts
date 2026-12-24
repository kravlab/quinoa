// A loaded Subtitle track: its file, its style and the Cues that are active now
// (ARCH-14, SUB-27).
import { createValue, type Observable } from "../observable.ts";
import type { Playback } from "../player-engine.ts";
import { createCueIndex } from "./cue-index.ts";
import type { Cue } from "./model.ts";
import { DEFAULT_TIMING } from "./timing.ts";

/** The font size of a track, in percent of the video height (SUB-40). */
export const DEFAULT_FONT_SIZE_PERCENT = 5;

/** A Subtitle track as the UI sees it. */
export interface SubtitleTrack {
  readonly fileName: string;
  /** In model order; it changes only when other Cues become active (SUB-27). */
  readonly activeCues: Observable<readonly Cue[]>;
  /** The style belongs to the track, not to its Cues (ARCH-14). */
  readonly fontSizePercent: number;
}

/** A Subtitle track as its owner sees it. */
export interface SubtitleTrackController {
  readonly track: SubtitleTrack;
  /** Stops following the playback and leaves no Cue active. */
  close(): void;
}

/** Whether both lists hold the same Cues, by identity, in the same order. */
const sameCues = (one: readonly Cue[], other: readonly Cue[]) =>
  one.length === other.length && one.every((cue, i) => cue === other[i]);

/** A track of `cues`, which are in model order, shown over `playback`. */
export function createSubtitleTrack({
  fileName,
  cues,
  playback,
}: {
  fileName: string;
  cues: readonly Cue[];
  playback: Observable<Playback>;
}): SubtitleTrackController {
  const index = createCueIndex(cues);
  const activeCues = createValue<readonly Cue[]>([]);
  // subscribe calls back at once, so the list is right from the start.
  const unsubscribe = playback.subscribe(({ timeMs }) => {
    const next = index.activeAt(timeMs, DEFAULT_TIMING);
    // The same Cues are the same list: the array held stays, and nobody is told.
    if (!sameCues(activeCues.get(), next)) activeCues.set(next);
  });
  return {
    track: {
      fileName,
      activeCues,
      fontSizePercent: DEFAULT_FONT_SIZE_PERCENT,
    },
    close() {
      unsubscribe();
      activeCues.set([]);
    },
  };
}
