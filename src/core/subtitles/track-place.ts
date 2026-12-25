// One of the two places for Subtitle tracks in a Playback session, and what can
// be done with the track in it (PLAY-14).
import type { Feedback } from "../feedback.ts";
import type { PickedFile } from "../file-access.ts";
import type { Notices } from "../notices.ts";
import {
  createValue,
  read,
  type Observable,
  type Value,
} from "../observable.ts";
import { Superseded } from "../open-engine.ts";
import type { Playback } from "../player-engine.ts";
import type { Reporter } from "../reporter.ts";
import { decodeSubtitles, type SubtitleDecoding } from "./decoding.ts";
import type { Encoding } from "./encodings.ts";
import { DEFAULT_FONT_SIZE_PERCENT, toFontSize } from "./font-size.ts";
import type { CueMove } from "./cue-navigation.ts";
import type { FrameRate, FrameRateSide } from "./frame-rate.ts";
import { loadTrackSource } from "./load.ts";
import { readSource, type TrackProblem, type TrackSource } from "./reading.ts";
import {
  createSubtitleTrack,
  type SubtitleTrack,
  type SubtitleTrackController,
} from "./subtitle-track.ts";
import type { TrackNumber } from "./track-number.ts";

/** A wish of the user to choose the encoding of a track (ERR-12). */
export interface EncodingRequest {
  readonly track: TrackNumber;
}

/**
 * What the commands may do with one place. All of it does nothing once the
 * Playback session is closed, and all but `load` while no track is loaded.
 */
export interface TrackPlaceControls {
  /**
   * Puts a track made of `file` into the place, shown and in the encoding chosen
   * automatically (SUB-43), or reports why there can be none and leaves the
   * place as it is (SUB-12). A newer load or an unload gives it up (ARCH-23): it
   * then changes and reports nothing. It rejects only for a bug.
   */
  load(file: PickedFile): Promise<void>;
  /** Leaves the place empty. */
  unload(): void;
  /** Hides a shown track and shows a hidden one. */
  toggleVisible(): void;
  /**
   * Sets the font size, moved into the range and rounded to the step (SUB-40).
   * The place keeps it for the tracks loaded later (SUB-43).
   */
  setFontSize(percent: number): void;
  /**
   * Reads the track again in this encoding; "auto" stands for the automatic
   * choice (SUB-5).
   */
  setEncoding(encoding: Encoding | "auto"): void;
  /**
   * Picks one frame rate of the Frame rate correction; null unsets it. A change
   * of it, or of the offset, is told as feedback (SUB-37).
   */
  setFrameRate(side: FrameRateSide, fps: FrameRate | null): void;
  /** Shows the Cues `ms` later than now, or earlier for a negative number. */
  stepOffset(ms: number): void;
  /** Takes the Subtitle offset back to 0. */
  resetOffset(): void;
  /**
   * Asks the UI to open the Encoding item of the track (ERR-12). Every call is a
   * request of its own.
   */
  openEncoding(): void;
}

/** A place as its Playback session sees it. */
export interface TrackPlace {
  /** null while no file is loaded. */
  readonly track: Observable<SubtitleTrack | null>;
  readonly controls: TrackPlaceControls;
  /**
   * The video time a move among the Cues of its track seeks to; null when the
   * move does nothing, also while no track is loaded (PLAY-7).
   */
  cueTarget(move: CueMove): number | null;
  /** Unloads the track, for good. */
  close(): void;
}

/** What the places of a session have in common. */
export interface TrackPlaceDependencies {
  /** What the video of the session reports. */
  readonly playback: Observable<Playback>;
  readonly subtitleDecoding: SubtitleDecoding;
  readonly reporter: Reporter;
  /** Where the Notices of `reporter` are, to close them. */
  readonly notices: Notices;
  /** Where a place puts its request for an Encoding item. */
  readonly encodingRequest: Value<EncodingRequest | null>;
  /** Where a place says what it has changed. */
  readonly feedback: Value<Feedback | null>;
}

/** The empty place `number`. */
export function createTrackPlace(
  number: TrackNumber,
  {
    playback,
    subtitleDecoding,
    reporter,
    notices,
    encodingRequest,
    feedback,
  }: TrackPlaceDependencies,
): TrackPlace {
  const track = createValue<SubtitleTrack | null>(null);
  /** The track with what it is made of, which the UI does not see (SUB-6). */
  let loaded: {
    readonly source: TrackSource;
    readonly controller: SubtitleTrackController;
  } | null = null;
  /** What the next track starts with, also after an unload (SUB-43). */
  let fontSizePercent = DEFAULT_FONT_SIZE_PERCENT;
  /** Cancels the load begun last; does nothing once that one has ended. */
  let loading: AbortController | null = null;
  let closed = false;

  /** Takes away the Notices about what is wrong with the text now (ERR-6). */
  const closeNotices = ({ problems }: SubtitleTrack) => {
    for (const { code } of read(problems)) {
      notices.closeAll(code, { track: number });
    }
  };
  /** Reports what is wrong with a new reading of the text. */
  const reportAll = (problems: readonly TrackProblem[]) => {
    for (const problem of problems) reporter.report(problem);
  };
  /** Closes the track in the place and puts `next` there; null leaves it empty. */
  const replaceWith = (next: typeof loaded) => {
    if (loaded) {
      closeNotices(loaded.controller.track);
      loaded.controller.close();
    }
    loaded = next;
    track.set(next && next.controller.track);
  };
  const unload = () => {
    loading?.abort(new Superseded());
    replaceWith(null);
  };
  /**
   * Sets the offset of the track to what `change` makes of it, and says so when
   * that is another one (SUB-37).
   */
  const changeOffset = (change: (offsetMs: number) => number) => {
    if (!loaded) return;
    const { controller } = loaded;
    const before = read(controller.track.offsetMs);
    const offsetMs = change(before);
    if (offsetMs === before) return;
    controller.setOffset(offsetMs);
    feedback.set({
      code: "sub.offset-changed",
      params: { track: number, offsetMs },
    });
  };

  return {
    track,
    cueTarget: (move) => loaded?.controller.cueTarget(move) ?? null,
    controls: {
      async load(file) {
        if (closed) return;
        loading?.abort(new Superseded());
        loading = new AbortController();
        const { signal } = loading;
        const next = await loadTrackSource(file, {
          track: number,
          subtitleDecoding,
          reporter,
          signal,
        });
        // It may have fired after the file was read but before this line.
        if (!next || signal.aborted) return;
        const { source, reading } = next;
        const controller = createSubtitleTrack({
          fileName: source.fileName,
          reading,
          fontSizePercent,
          playback,
        });
        replaceWith({ source, controller });
        reportAll(reading.problems);
      },
      unload,
      toggleVisible() {
        loaded?.controller.toggleVisible();
      },
      setFontSize(percent) {
        if (!loaded) return;
        fontSizePercent = toFontSize(percent);
        loaded.controller.setFontSize(fontSizePercent);
      },
      setEncoding(encoding) {
        if (!loaded) return;
        const { source, controller } = loaded;
        const manual = encoding === "auto" ? undefined : encoding;
        const reading = readSource(
          source,
          decodeSubtitles(source.bytes, subtitleDecoding, manual),
        );
        closeNotices(controller.track);
        controller.setReading(reading);
        reportAll(reading.problems);
      },
      setFrameRate(side, fps) {
        if (!loaded) return;
        const { controller } = loaded;
        const before = read(controller.track.frameRates);
        controller.setFrameRate(side, fps);
        const after = read(controller.track.frameRates);
        // The same object while nothing else was picked.
        if (after === before) return;
        feedback.set({
          code: "sub.frame-rate-changed",
          params: { track: number, ...after },
        });
      },
      stepOffset(ms) {
        changeOffset((offsetMs) => offsetMs + ms);
      },
      resetOffset() {
        changeOffset(() => 0);
      },
      openEncoding() {
        if (loaded) encodingRequest.set({ track: number });
      },
    },
    close() {
      closed = true;
      unload();
    },
  };
}
