// The code catalog of ERR-2: every error, warning and log-only event of core,
// with what Appendix A of the specification states about it.
import type { PlainCommandId } from "./commands.ts";

/** How bad an event is; a log-only one is never shown (ERR-1). */
export type Level = "error" | "warning" | "log-only";

/** Why a picked video could not be opened (OPEN-7). */
export type OpenFailureReason = "unsupported" | "unreadable";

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
  "app.unexpected-error": Record<string, never>;
  "play.failed": Record<string, never>;
  "sub.file-not-readable": { readonly file: string };
  "sub.format-not-recognized": { readonly file: string };
  "sub.too-large": { readonly file: string };
  "sub.unparsable": { readonly file: string };
  "sub.partly-skipped": {
    readonly file: string;
    /** How many blocks were left out as broken. */
    readonly count: number;
    /** The 1-based line of the first of them. */
    readonly firstLine: number;
  };
}

/** The id of one code. */
export type CodeId = keyof CodeParams;

/** One occurrence of a code, with the parameters that belong to that code. */
export type Report = {
  [Code in CodeId]: { readonly code: Code; readonly params: CodeParams[Code] };
}[CodeId];

/**
 * The commands an action of a code may name (Appendix A): the UI has a button
 * text `command.<id>` for each, and runs it without arguments.
 */
export type CodeActionId = Extract<
  PlainCommandId,
  "app.open-file" | "app.reload" | "play.retry"
>;

/** What core does with a code. */
export interface CodeEntry {
  readonly level: Level;
  /** "once-per-series" is the rule of ERR-9. */
  readonly notice: "never" | "always" | "once-per-series";
  /** Where the code is also shown, at the object it is about (ERR-4). */
  readonly inline: "none" | "video-area";
  readonly actions: readonly CodeActionId[];
}

/** The catalog, as data (ERR-2). */
export const CODES: Readonly<Record<CodeId, CodeEntry>> = {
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
  // Appendix A also marks the track's row for the next two, with "Change
  // encoding" and, for the first, "Unload"; both come with the Subtitles menu.
  "sub.unparsable": {
    level: "error",
    notice: "always",
    inline: "none",
    actions: [],
  },
  "sub.partly-skipped": {
    level: "warning",
    notice: "always",
    inline: "none",
    actions: [],
  },
};
