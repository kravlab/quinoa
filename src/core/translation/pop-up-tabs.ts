// The Tabs of the Translation pop-up and the lookups that fill them (ARCH-16,
// ARCH-17).
import type { Report } from "../codes.ts";
import { createValue, read, type Observable } from "../observable.ts";
import type { Reporter } from "../reporter.ts";
import { cueText, type ClickedWord } from "../subtitles/words.ts";
import type {
  TranslationRequest,
  TranslationResult,
  TranslationSource,
  TranslationSourceType,
} from "./translation-source.ts";

/** What is reported for a bug, as for a failing command (ERR-14). */
export const UNEXPECTED_ERROR: Report = {
  code: "app.unexpected-error",
  params: {},
};

/** What a Tab shows: that its lookup goes on, or how it has ended. */
export type TabLookup = { readonly kind: "running" } | TranslationResult;

/** One Tab: what one Translation source has for the Word. */
export interface PopUpTab {
  /** The id of the source. */
  readonly id: string;
  /** The title of the Tab. */
  readonly name: string;
  readonly lookup: Observable<TabLookup>;
}

/** Starts the lookup of `request` in `source` and gives its state. */
function startLookup(
  source: TranslationSource,
  request: TranslationRequest,
  { reporter, signal }: { reporter: Reporter; signal: AbortSignal },
): Observable<TabLookup> {
  const lookup = createValue<TabLookup>({ kind: "running" });
  /** Puts the end of the lookup into the Tab, a failure with its report. */
  const run = async () => {
    let result: TranslationResult;
    let cause: unknown;
    try {
      result = await source.lookUp(request, signal);
    } catch (bug) {
      result = { kind: "failed", report: UNEXPECTED_ERROR };
      cause = bug;
    }
    // Whether it rejected or had answered already when the signal fired.
    if (signal.aborted) return;
    if (result.kind === "failed") reporter.report(result.report, cause);
    lookup.set(result);
  };
  void run();
  return lookup;
}

/**
 * The Tabs for a clicked Word, one per source of Words that is shown in a Tab,
 * with their lookups begun. `signal` cancels these: a cancelled one changes and
 * reports nothing more (ARCH-23).
 */
export function openTabs(
  { word, cue }: ClickedWord,
  {
    sourceTypes,
    reporter,
    signal,
  }: {
    sourceTypes: readonly TranslationSourceType[];
    reporter: Reporter;
    signal: AbortSignal;
  },
): readonly PopUpTab[] {
  const request: TranslationRequest = {
    text: word.text,
    kind: "word",
    context: cueText(cue),
  };
  return sourceTypes
    .flatMap(({ sources }) => read(sources))
    .filter(
      ({ translates, shownIn }) =>
        translates.includes("word") && shownIn === "tab",
    )
    .map((source) => ({
      id: source.id,
      name: source.name,
      lookup: startLookup(source, request, { reporter, signal }),
    }));
}
