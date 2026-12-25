// The code catalog of ERR-2: every error, warning and log-only event of core,
// with what Appendix A of the specification states about it.
import type {
  CommandCall,
  PlainCommandId,
  TrackCommandId,
} from "./commands.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";

/** How bad an event is; a log-only one is never shown (ERR-1). */
export type Level = "error" | "warning" | "log-only";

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
  "open.state-unavailable": Record<string, never>;
  "app.unexpected-error": Record<string, never>;
  "play.failed": Record<string, never>;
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
  "store.settings-not-saved": Record<string, never>;
  "store.state-not-saved": { readonly reason: SaveFailureReason };
}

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

/**
 * The commands an action of a code may name (Appendix A): the UI has a button
 * text `command.<id>` for each. Each takes nothing, or only the track that the
 * code is about.
 */
export type CodeActionId = Extract<
  PlainCommandId | TrackCommandId,
  | "app.open-file"
  | "app.reload"
  | "play.retry"
  | "sub.open-encoding"
  | "sub.unload"
>;

/** The call of the command of an action. */
export type ActionCall = Extract<CommandCall, { readonly id: CodeActionId }>;

/** What core does with a code; `Action` is what its actions may name. */
export interface CodeEntry<Action extends CodeActionId = CodeActionId> {
  readonly level: Level;
  /** "once-per-series" is the rule of ERR-9. */
  readonly notice: "never" | "always" | "once-per-series";
  /** Where the code is also shown, at the object it is about (ERR-4). */
  readonly inline: "none" | "video-area" | "track-row";
  readonly actions: readonly Action[];
}

/**
 * What the actions of `Code` may name: a command of a track only when the
 * parameters of the code say which track, since `actionsOf` takes it from there.
 */
type ActionOf<Code extends CodeId> = CodeParams[Code] extends {
  readonly track: TrackNumber;
}
  ? CodeActionId
  : Exclude<CodeActionId, TrackCommandId>;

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
  "play.failed": {
    level: "error",
    notice: "never",
    inline: "video-area",
    actions: ["play.retry", "app.open-file"],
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
};

/** The call of the command `id` for a report, about `track` if it has one. */
function actionCall(
  id: CodeActionId,
  track: TrackNumber | undefined,
): ActionCall {
  switch (id) {
    case "sub.open-encoding":
    case "sub.unload":
      // CODES names these only for codes whose parameters have a track.
      return { id, args: { track: track! } };
    default:
      return { id };
  }
}

/** The commands that the actions of a report run, in the order of the catalog. */
export function actionsOf({ code, params }: Report): readonly ActionCall[] {
  const track = "track" in params ? params.track : undefined;
  return CODES[code].actions.map((id) => actionCall(id, track));
}
