// The code catalog of ERR-2: every error, warning and log-only event of core,
// with what Appendix A of the specification states about it.
import type { CodeParams } from "./code-params.ts";
import type {
  DictionaryCommandId,
  PlainCommandId,
  TrackCommandId,
} from "./commands.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";

export type {
  CodeParams,
  OpenFailureReason,
  SaveFailureReason,
} from "./code-params.ts";

/** How bad an event is; a log-only one is never shown (ERR-1). */
export type Level = "error" | "warning" | "log-only";

/** The id of one code. */
export type CodeId = keyof CodeParams;

/** One occurrence of a code, with the parameters that belong to that code. */
export type Report = {
  [Code in CodeId]: { readonly code: Code; readonly params: CodeParams[Code] };
}[CodeId];

/** What is reported for a bug, as for a failing command (ERR-14). */
export const UNEXPECTED_ERROR: Report = {
  code: "app.unexpected-error",
  params: {},
};

/** What is reported when the storage of the dictionaries cannot be opened. */
export const DICTIONARIES_UNAVAILABLE: Report = {
  code: "dict.unavailable",
  params: {},
};

/** What is reported when the browser does not keep the storage for good. */
export const STORAGE_NOT_PERSISTED: Report = {
  code: "store.not-persisted",
  params: {},
};

/**
 * The commands an action of a code may name (Appendix A): the UI has a button
 * text `command.<id>` for each. Each takes nothing, or only the track or the
 * dictionary that the code is about.
 */
export type CodeActionId = Extract<
  PlainCommandId | TrackCommandId | DictionaryCommandId,
  | "app.install"
  | "app.open-file"
  | "app.reload"
  | "app.download-decoder-and-open"
  | "app.download-decoder"
  | "dict.dismiss-failed"
  | "dict.pick-again"
  | "play.retry"
  | "pop.retry-lookup"
  | "sub.open-encoding"
  | "sub.unload"
>;

/** What core does with a code; `Action` is what its actions may name. */
export interface CodeEntry<Action extends CodeActionId = CodeActionId> {
  readonly level: Level;
  /** "once-per-series" is the rule of ERR-9. */
  readonly notice: "never" | "always" | "once-per-series";
  /** Where the code is also shown, at the object it is about (ERR-4). */
  readonly inline:
    | "none"
    | "video-area"
    | "track-row"
    | "dictionary-row"
    | "dictionary-settings"
    /** Both the dictionary settings and the Translation pop-up (STORE-19). */
    | "dictionary-settings-and-pop-up"
    | "tab";
  readonly actions: readonly Action[];
  /** A warning that does not hide by itself, as an error never does (ERR-6). */
  readonly staysUntilClosed?: true;
}

/**
 * What the actions of `Code` may name: a command of a track or of a dictionary
 * only when the parameters of the code say which one, since `actionsOf` takes it
 * from there.
 */
type ActionOf<Code extends CodeId> = Exclude<
  CodeActionId,
  | (CodeParams[Code] extends { readonly track: TrackNumber }
      ? never
      : TrackCommandId)
  | (CodeParams[Code] extends { readonly dictionary: string }
      ? never
      : DictionaryCommandId)
>;

/** The catalog, as data (ERR-2). */
export const CODES: {
  readonly [Code in CodeId]: CodeEntry<ActionOf<Code>>;
} = {
  "open.no-single-video": {
    level: "error",
    notice: "always",
    inline: "none",
    actions: [],
  },
  "open.files-ignored": {
    level: "warning",
    notice: "always",
    inline: "none",
    actions: [],
  },
  "open.video-cannot-open": {
    level: "error",
    notice: "always",
    inline: "video-area",
    actions: ["app.open-file"],
  },
  "open.needs-decoder": {
    level: "error",
    notice: "always",
    inline: "video-area",
    actions: ["app.download-decoder-and-open", "app.open-file"],
  },
  "open.state-unavailable": {
    level: "warning",
    notice: "always",
    inline: "none",
    actions: [],
  },
  "app.unexpected-error": {
    level: "error",
    notice: "once-per-series",
    inline: "none",
    actions: ["app.reload"],
  },
  "app.decoder-not-downloaded": {
    level: "error",
    notice: "always",
    inline: "none",
    actions: ["app.download-decoder"],
  },
  "play.failed": {
    level: "error",
    notice: "never",
    inline: "video-area",
    actions: ["play.retry", "app.open-file"],
  },
  // Only logged while a video opens, with `Reporter.logOnly`: it plays anyway.
  "play.audio-track-failed": {
    level: "error",
    notice: "always",
    inline: "none",
    actions: [],
  },
  "play.sound-needs-decoder": {
    level: "warning",
    notice: "always",
    inline: "none",
    actions: ["app.download-decoder"],
    staysUntilClosed: true,
  },
  "sub.file-not-readable": {
    level: "error",
    notice: "always",
    inline: "none",
    actions: [],
  },
  "sub.format-not-recognized": {
    level: "error",
    notice: "always",
    inline: "none",
    actions: [],
  },
  "sub.too-large": {
    level: "error",
    notice: "always",
    inline: "none",
    actions: [],
  },
  "sub.unparsable": {
    level: "error",
    notice: "always",
    inline: "track-row",
    actions: ["sub.open-encoding", "sub.unload"],
  },
  "sub.wrong-encoding": {
    level: "warning",
    notice: "always",
    inline: "track-row",
    actions: ["sub.open-encoding"],
  },
  "sub.partly-skipped": {
    level: "warning",
    notice: "always",
    inline: "track-row",
    actions: ["sub.open-encoding"],
  },
  "dict.not-enough-space": {
    level: "error",
    notice: "always",
    inline: "none",
    actions: [],
  },
  "dict.import-failed": {
    level: "error",
    notice: "always",
    inline: "dictionary-row",
    actions: ["dict.pick-again", "dict.dismiss-failed"],
  },
  "dict.hunspell-unusable": {
    level: "warning",
    notice: "always",
    inline: "dictionary-row",
    actions: [],
  },
  "dict.not-readable": {
    level: "error",
    notice: "never",
    inline: "tab",
    actions: ["pop.retry-lookup"],
  },
  "dict.damaged": {
    level: "error",
    notice: "never",
    inline: "dictionary-row",
    actions: ["dict.pick-again"],
  },
  "dict.unavailable": {
    level: "error",
    notice: "never",
    inline: "dictionary-settings-and-pop-up",
    actions: [],
  },
  // A refusal at start is only logged, with `Reporter.logOnly` (STORE-18).
  "store.not-persisted": {
    level: "warning",
    notice: "always",
    inline: "dictionary-settings",
    actions: ["app.install"],
  },
  // Raised at most once in a run of the app: the storage is opened only once.
  "store.settings-not-saved": {
    level: "error",
    notice: "always",
    inline: "none",
    actions: [],
  },
  "store.state-not-saved": {
    level: "error",
    notice: "once-per-series",
    inline: "none",
    actions: [],
  },
  "build.new-version": {
    level: "warning",
    notice: "always",
    inline: "none",
    actions: ["app.reload"],
    staysUntilClosed: true,
  },
  "build.close-other-windows": {
    level: "warning",
    notice: "always",
    inline: "none",
    actions: [],
    staysUntilClosed: true,
  },
  // Logged at every start (BUILD-23).
  "build.version": {
    level: "log-only",
    notice: "never",
    inline: "none",
    actions: [],
  },
};
