// What each code of ERR-2 says besides its id: the parameters that Appendix A of
// the specification gives it.
import type { AudioTrackName } from "./audio/audio-track.ts";
import type { ImportFailureReason } from "./dictionaries/dictionary-importer.ts";
import type { FormsFailureReason } from "./dictionaries/forms-failure.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";

/** Why a picked video could not be opened (OPEN-7). */
export type OpenFailureReason = "unsupported" | "unreadable";

/** Why a write failed; the user can help against a full storage (STORE-15). */
export type SaveFailureReason = "storage-full" | "other";

/**
 * The parameters of each code: core returns no text, so the UI builds the
 * sentence from these (ARCH-8). The keys are the stable ids of ERR-18.
 */
export interface CodeParams {
  "open.no-single-video": Record<string, never>;
  "open.files-ignored": { readonly names: readonly string[] };
  "open.video-cannot-open": {
    readonly file: string;
    readonly reason: OpenFailureReason;
  };
  /** The browser cannot play the file, and the decoder that might is not there. */
  "open.needs-decoder": { readonly file: string };
  "open.state-unavailable": { readonly file: string };
  "app.unexpected-error": Record<string, never>;
  "app.decoder-not-downloaded": Record<string, never>;
  "play.failed": { readonly file: string };
  /** The video plays, and no Audio track of it can be without the decoder. */
  "play.sound-needs-decoder": { readonly file: string };
  /** The Audio track that could not be put in place. */
  "play.audio-track-failed": AudioTrackName;
  "sub.file-not-readable": { readonly file: string };
  "sub.format-not-recognized": { readonly file: string };
  "sub.too-large": { readonly file: string };
  "sub.unparsable": { readonly track: TrackNumber; readonly file: string };
  "sub.wrong-encoding": { readonly track: TrackNumber; readonly file: string };
  "sub.partly-skipped": {
    readonly track: TrackNumber;
    readonly file: string;
    /** How many blocks were left out as broken. */
    readonly count: number;
    /** The 1-based line of the first of them. */
    readonly firstLine: number;
  };
  "dict.not-enough-space": {
    readonly neededBytes: number;
    /** Never below 0. */
    readonly freeBytes: number;
  };
  "dict.import-failed": {
    /** The id of its row. */
    readonly dictionary: string;
    /**
     * The name the dictionary gives itself; the base name of its files when the
     * import failed before that was read.
     */
    readonly name: string;
    readonly reason: ImportFailureReason;
  };
  "dict.hunspell-unusable": {
    /** The id of its row. */
    readonly dictionary: string;
    /** The name the dictionary gives itself. */
    readonly name: string;
    readonly reason: FormsFailureReason;
  };
  /** `dictionary` is the id of the dictionary, which is the one of its Tab. */
  "dict.not-readable": { readonly dictionary: string };
  "dict.damaged": {
    /** The id of its row. */
    readonly dictionary: string;
    /** The name the dictionary gives itself; null when it cannot be read. */
    readonly name: string | null;
  };
  "dict.unavailable": Record<string, never>;
  "store.not-persisted": Record<string, never>;
  "store.settings-not-saved": Record<string, never>;
  "store.state-not-saved": { readonly reason: SaveFailureReason };
  /** A video that is open has to be picked again after the reload (BUILD-12). */
  "build.new-version": { readonly videoOpen: boolean };
  "build.close-other-windows": Record<string, never>;
  /** `version` is the commit that was built (BUILD-23). */
  "build.version": { readonly version: string };
}
