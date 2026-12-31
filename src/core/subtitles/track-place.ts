// One of the two places for Subtitle tracks in a Playback session, and what can
// be done with the track in it (PLAY-14).
import type { Feedback } from "../feedback.ts";
import type { PickedFile } from "../file-access.ts";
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
import { toFontSize, type FontSizeMemory } from "./font-size.ts";
import type { CueMove } from "./cue-navigation.ts";
import type { FrameRate, FrameRateSide } from "./frame-rate.ts";
import { loadTrackSource } from "./load.ts";
import { readSource, type TrackProblem } from "./reading.ts";
import {
  isMadeOf,
  restoreTrack,
  stateOf,
  type LoadedTrack,
} from "./stored-track.ts";
import { createSubtitleTrack, type SubtitleTrack } from "./subtitle-track.ts";
import type { TrackNumber } from "./track-number.ts";
import type { TrackState } from "./track-state.ts";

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
   * Sets the font size, moved into the range and rounded to 0.1 % (SUB-40).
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
  /** Shows the Cues `ms` later than the file says, earlier for a negative one. */
  setOffset(ms: number): void;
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
  /**
   * Loads the SRT file picked together with the video as `controls.load` does,
   * but a track of the same bytes stays, with all of its state (STORE-9).
   */
  loadWithVideo(file: PickedFile): Promise<void>;
  /** What a Video state holds of its track now; null while it is empty. */
  state(): TrackState | null;
  /** Unloads the track, for good. */
  close(): void;
}

/** What the places of a session have in common. */
export interface TrackPlaceDependencies {
  /** What the video of the session reports. */
  readonly playback: Observable<Playback>;
  readonly subtitleDecoding: SubtitleDecoding;
  /** Where the font size of a place comes from, and where a chosen one goes. */
  readonly fontSizes: FontSizeMemory;
  readonly reporter: Reporter;
  /** Where a place puts its request for an Encoding item. */
  readonly encodingRequest: Value<EncodingRequest | null>;
  /** Where a place says what it has changed. */
  readonly feedback: Value<Feedback | null>;
  /**
   * Called after every change of what a Video state holds of a track
   * (STORE-10), and after nothing else: restoring or closing is no change.
   */
  onChange(): void;
}

/**
 * The place `number`, with the track that was remembered for it, or empty when
 * there is none.
 */
export function createTrackPlace(
  number: TrackNumber,
  {
    playback,
    subtitleDecoding,
    fontSizes,
    reporter,
    encodingRequest,
    feedback,
    onChange,
  }: TrackPlaceDependencies,
  remembered: TrackState | null,
): TrackPlace {
  /** The track with what it is made of, which the UI does not see (SUB-6). */
  let loaded: LoadedTrack | null =
    remembered &&
    restoreTrack(remembered, { track: number, subtitleDecoding, playback });
  const track = createValue(loaded && loaded.controller.track);
  /** What the next track starts with, also after an unload (SUB-43). */
  let fontSizePercent =
    remembered?.fontSizePercent ?? fontSizes.initial(number);
  /** Cancels the load begun last; does nothing once that one has ended. */
  let loading: AbortController | null = null;
  let closed = false;

  /** Takes away the Notices about what is wrong with the text now (ERR-6). */
  const closeNotices = ({ problems }: SubtitleTrack) => {
    for (const { code } of read(problems)) {
      reporter.closeNotices(code, { track: number });
    }
  };
  /** Reports what is wrong with a new reading of the text. */
  const reportAll = (problems: readonly TrackProblem[]) => {
    for (const problem of problems) reporter.report(problem);
  };
  /** Closes the track in the place and puts `next` there; null leaves it empty. */
  const replaceWith = (next: LoadedTrack | null) => {
    if (loaded) {
      closeNotices(loaded.controller.track);
      loaded.controller.close();
    }
    loaded = next;
    track.set(next && next.controller.track);
  };
  /** Gives up a load and leaves the place without a track. */
  const empty = () => {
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
    onChange();
  };

  /**
   * The load of `controls.load`; with `keepsSameBytes`, a file that holds what
   * the track there is made of leaves that track as it is.
   */
  const load = async (file: PickedFile, keepsSameBytes = false) => {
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
    if (keepsSameBytes && loaded && isMadeOf(loaded, source.bytes)) return;
    const controller = createSubtitleTrack({
      fileName: source.fileName,
      reading,
      fontSizePercent,
      playback,
    });
    replaceWith({ source, controller });
    reportAll(reading.problems);
    onChange();
  };

  return {
    track,
    cueTarget: (move) => loaded?.controller.cueTarget(move) ?? null,
    loadWithVideo: (file) => load(file, true),
    state: () => loaded && stateOf(loaded),
    controls: {
      load: (file) => load(file),
      unload() {
        const held = loaded;
        empty();
        if (held) onChange();
      },
      toggleVisible() {
        if (!loaded) return;
        loaded.controller.toggleVisible();
        onChange();
      },
      setFontSize(percent) {
        if (!loaded) return;
        const next = toFontSize(percent);
        if (next === fontSizePercent) return;
        fontSizePercent = next;
        loaded.controller.setFontSize(fontSizePercent);
        fontSizes.chosen(number, fontSizePercent);
        onChange();
      },
      setEncoding(encoding) {
        if (!loaded) return;
        const { source, controller } = loaded;
        const manual = encoding === "auto" ? undefined : encoding;
        const reading = readSource(
          source,
          decodeSubtitles(source.bytes, subtitleDecoding, manual),
        );
        const before = stateOf(loaded).encoding;
        closeNotices(controller.track);
        controller.setReading(reading);
        reportAll(reading.problems);
        // Only the encoding chosen by hand is kept.
        if (stateOf(loaded).encoding !== before) onChange();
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
        onChange();
      },
      stepOffset(ms) {
        changeOffset((offsetMs) => offsetMs + ms);
      },
      setOffset(ms) {
        changeOffset(() => ms);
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
      empty();
    },
  };
}
