// The Tabs of the Translation pop-up and the lookups that fill them (ARCH-16,
// ARCH-17).
import { UNEXPECTED_ERROR } from "../codes.ts";
import { createValue, onChange, read, type Observable } from "../observable.ts";
import { Superseded } from "../open-engine.ts";
import type { Reporter } from "../reporter.ts";
import { cueText, type ClickedWord } from "../subtitles/words.ts";
import { arrangeTabs, type PlacedTab } from "./arrange-tabs.ts";
import type {
  TranslationRequest,
  TranslationResult,
  TranslationSource,
  TranslationSourceType,
} from "./translation-source.ts";

/** What a Tab shows: that its lookup goes on, or how it has ended. */
export type TabLookup = { readonly kind: "running" } | TranslationResult;

/** One Tab: what one Translation source has for the Word. */
export interface PopUpTab {
  /**
   * The id of the source that it was made for, also when it stands for a new import of
   * the same dictionary by now, or for none any more (POP-27).
   */
  readonly id: string;
  /** The title of the Tab. */
  readonly name: string;
  readonly lookup: Observable<TabLookup>;
}

/** The Tabs of a pop-up as their owner sees them. */
export interface OpenTabs {
  /** As `PopUp.tabs` says. */
  readonly tabs: Observable<readonly PopUpTab[]>;
  /** As `PopUp.openTab` says. */
  readonly openTab: Observable<string | null>;
  /** As `PopUpControls.retryLookup` says. */
  retry(id: string): void;
  /**
   * Stops following the sources and cancels the lookups. A cancelled one changes
   * and reports nothing more (ARCH-23).
   */
  close(): void;
}

/** A Tab with what starts its lookup again and what cancels it. */
interface CancellableTab {
  readonly tab: PopUpTab;
  /** Asks `current`, the object that stands for the source now. */
  retry(current: TranslationSource): void;
  cancel(): void;
}

/** The Tab of `source`, with the lookup of `request` begun. */
function createTab(
  source: TranslationSource,
  request: TranslationRequest,
  reporter: Reporter,
): CancellableTab {
  const cancellation = new AbortController();
  const { signal } = cancellation;
  const lookup = createValue<TabLookup>({ kind: "running" });
  /** Puts the end of a lookup into the Tab, a failure with its report. */
  const run = async (asked: TranslationSource) => {
    let result: TranslationResult;
    try {
      result = await asked.lookUp(request, signal);
    } catch (bug) {
      result = { kind: "failed", report: UNEXPECTED_ERROR, cause: bug };
    }
    // Whether it rejected or had answered already when the signal fired.
    if (signal.aborted) return;
    if (result.kind === "failed") {
      const { kind, report, cause } = result;
      reporter.report(report, cause);
      lookup.set({ kind, report });
      return;
    }
    lookup.set(result);
  };
  void run(source);
  return {
    tab: { id: source.id, name: source.name, lookup },
    retry(current) {
      if (lookup.get().kind !== "failed") return;
      lookup.set({ kind: "running" });
      void run(current);
    },
    cancel: () => cancellation.abort(new Superseded()),
  };
}

/**
 * The Tabs for a clicked Word, one per source of Words that is shown in a Tab,
 * with their lookups begun.
 */
export function openTabs(
  { word, cue }: ClickedWord,
  {
    sourceTypes,
    reporter,
  }: {
    sourceTypes: readonly TranslationSourceType[];
    reporter: Reporter;
  },
): OpenTabs {
  const request: TranslationRequest = {
    text: word.text,
    kind: "word",
    context: cueText(cue),
  };
  /** The sources that have a Tab now, in the order of the Tabs. */
  const shownSources = () =>
    sourceTypes
      .flatMap(({ sources }) => read(sources))
      .filter(
        ({ translates, shownIn }) =>
          translates.includes("word") && shownIn === "tab",
      );
  const tabs = createValue<readonly PopUpTab[]>([]);
  const openTab = createValue<string | null>(null);
  /**
   * The id of the Tab that a change by another tab has found open with its article: it
   * stays the open one, also through the changes of this tab, as long as that Tab is
   * there (POP-27).
   */
  let keptOpen: string | null = null;
  /** Lets another Tab be the open one when the Tabs or their lookups say so. */
  const updateOpenTab = () => {
    const all = tabs.get();
    const promising = all.find(({ lookup }) => {
      const { kind } = read(lookup);
      return kind === "running" || kind === "found";
    });
    openTab.set(keptOpen ?? (promising ?? all[0])?.id ?? null);
  };
  /** A new Tab for `source`, whose lookup may change which one is open. */
  const addTab = (source: TranslationSource): CancellableTab => {
    const added = createTab(source, request, reporter);
    // Never ended: the lookup of a cancelled Tab does not change any more.
    onChange(added.tab.lookup, updateOpenTab);
    return added;
  };
  /** The Tabs in their order. */
  let placed: readonly PlacedTab<CancellableTab>[] = [];
  /**
   * Gives every source there is now its Tab, a new one with a lookup, and cancels the
   * lookups of the Tabs that go: those of the sources that have gone, but not one with
   * an article when another tab has made the change (POP-27).
   */
  const update = (isChangedElsewhere: boolean) => {
    const before = placed;
    /** Whether another tab must not take this Tab, or its place as the open one. */
    const isKept = ({ lookup }: PopUpTab) =>
      isChangedElsewhere && read(lookup).kind === "found";
    const open = tabs.get().find(({ id }) => id === openTab.get());
    if (isChangedElsewhere) keptOpen = open && isKept(open) ? open.id : null;
    placed = arrangeTabs(before, shownSources(), ({ tab }) => isKept(tab)).map(
      (one) => ({ ...one, tab: one.tab ?? addTab(one.source) }),
    );
    // Gone by the own removal or disabling of this tab, which ends the choice.
    if (!placed.some(({ tab }) => tab.tab.id === keptOpen)) keptOpen = null;
    for (const { tab } of before) {
      if (!placed.some((one) => one.tab === tab)) tab.cancel();
    }
    const [now, shown] = [placed.map(({ tab }) => tab.tab), tabs.get()];
    // Most changes of the sources concern nothing that the Tabs show.
    const isSame =
      now.length === shown.length && now.every((tab, at) => tab === shown[at]);
    if (!isSame) tabs.set(now);
    updateOpenTab();
  };
  update(false);
  const endings = sourceTypes.map((type) =>
    onChange(type.sources, () => update(type.isChangedElsewhere?.() ?? false)),
  );
  return {
    tabs,
    openTab,
    retry(id) {
      const found = placed.find(({ tab }) => tab.tab.id === id);
      found?.tab.retry(found.source);
    },
    close() {
      endings.forEach((end) => end());
      placed.forEach(({ tab }) => tab.cancel());
    },
  };
}
