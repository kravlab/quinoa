// The list of the dictionaries of this tab: what it knows of the pool, the entries and
// its own work together make the rows (STORE-21, STORE-23).
import type { Observable } from "../observable.ts";
import {
  applied,
  enabledAs,
  foundDamaged,
  imported,
  ordered,
  removed,
  type Entries,
  type EntriesChange,
} from "./dictionary-entries.ts";
import type { DictionaryList, ImportRow } from "./dictionary-list.ts";
import { createDictionaryReplacements } from "./dictionary-replacements.ts";
import type {
  DictionaryStore,
  StoredDictionaries,
  StoredDictionary,
} from "./dictionary-store.ts";
import { createPoolContents } from "./pool-contents.ts";
import { resolveList, type ResolvedDictionary } from "./resolve-list.ts";
import type { SavedDictionaryList } from "./saved-dictionary-list.ts";
import { createShownList, type EnabledDictionaries } from "./shown-list.ts";

/** The list and what changes the dictionaries of the store in it. */
export interface ListedDictionaries {
  readonly list: Pick<DictionaryList, "subscribe" | "get" | "find">;
  /** Only what `takeOver` changes counts as a change of another tab. */
  readonly enabled: Observable<EnabledDictionaries>;
  /** Makes the rows follow all that is known now; it changes nothing else. */
  update(): void;
  /**
   * Lists what the store had when it opened, once the entries are known, before what
   * was picked since. Gives the ids of the dictionaries imported by then that have
   * replaced another one, which is to be finished.
   */
  start(stored: StoredDictionaries): readonly string[];
  /** Counts the changes of the pool that this tab has made. */
  changes(): number;
  /** Lists what the store holds now, whichever tab has changed it (STORE-23). */
  takeOver(stored: StoredDictionaries): void;
  /** Whether a page seems to have ended before its operation did. */
  needsRepair(): boolean;
  /**
   * Brings the Dictionary list up to date where that is so, which only a start does
   * (STORE-23). To be called only when both the pool and the entries were just read,
   * as another tab may still be at it, whose newer dictionary would seem to be the
   * older one otherwise. Gives the ids of the dictionaries whose replacement of
   * another one is to be finished.
   */
  repair(): readonly string[];
  /**
   * Lists a dictionary that this tab has just imported, which replaces `olders`, all
   * other imports of it that there are, whether or not this tab lists them (DICT-31).
   */
  imported(dictionary: StoredDictionary, olders: readonly string[]): void;
  /** Deletes what this dictionary has replaced; rejects when a file stays. */
  finishReplacing(id: string): Promise<void>;
  /**
   * Changes the entry of a listed dictionary, which gets one if it has none.
   * `change` is given its id and those of what it has replaced, one of which has it.
   */
  changeEntry(
    id: string,
    change: (ids: readonly string[]) => EntriesChange,
  ): void;
  /** Gives the listed dictionaries with these ids this order among themselves. */
  order(ids: readonly string[]): void;
  /**
   * Removes a listed dictionary: its row at once, its file and its entry after
   * `started`. Rejects when a file cannot be deleted, and has the row back then.
   */
  remove(id: string, started: Promise<unknown>): Promise<void>;
}

/** The ids by which a dictionary can have its entry, the oldest one first. */
const idsOf = ({ id, replaced }: ResolvedDictionary) => [...replaced, id];

/** A list without anything stored yet. */
export function createListedDictionaries({
  store,
  saved,
  importRows,
  isUnfinished,
  isFoundDamaged,
  onGone,
  onPoolChanged,
}: {
  store: DictionaryStore;
  saved: SavedDictionaryList;
  /** The rows of the imports of this tab and those of the others (DICT-33). */
  importRows: () => readonly ImportRow[];
  /** Whether this is the id of an import, of any tab, that has not succeeded. */
  isUnfinished: (id: string) => boolean;
  /** Whether a lookup of this tab has found this dictionary damaged. */
  isFoundDamaged: (id: string) => boolean;
  /** Told of each dictionary whose row has gone. */
  onGone: (id: string) => void;
  /** Told when this tab has changed what the pool holds. */
  onPoolChanged: () => void;
}): ListedDictionaries {
  const pool = createPoolContents({ isUnfinished });
  const shown = createShownList();
  /** The dictionaries whose removal has not ended. */
  const removing = new Set<string>();
  /**
   * What the entries of the dictionaries would be that were imported before it is
   * known what is stored; null from then on.
   */
  let early: Entries | null = [];
  /** The entries as they are known now. */
  const entries = () => early ?? saved.entries();
  /** Deletes a file, and knows of it. */
  const deleteFile = async (id: string) => {
    await store.remove(id);
    pool.removed(id);
    onPoolChanged();
  };
  const replacements = createDictionaryReplacements({
    deleteFile,
    entries,
    change: (one) => change(one),
    isFoundDamaged,
  });
  /** The dictionaries to list, also those that are being removed. */
  const resolved = () =>
    resolveList(pool.state(), entries(), replacements.all());

  /** Shows all that is known now, which another tab has changed if `changedElsewhere`. */
  const show = (changedElsewhere: boolean) => {
    const stored = resolved();
    const contents = {
      stored,
      imports: importRows(),
      describe: pool.state().describe,
      isHidden: (id: string) => removing.has(id),
      isFoundDamaged,
    };
    const gone = shown.show(contents, changedElsewhere);
    pool.forgetGone(stored.flatMap(({ replaced }) => replaced));
    for (const id of gone) onGone(id);
  };
  /** Shows a change that this tab has made. */
  const update = () => show(false);
  /** Makes these changes of the entries in order, and shows them. */
  const change = (...changes: readonly EntriesChange[]) => {
    /** Applies all the changes to the entries it is given, one after another. */
    const all: EntriesChange = (before) => applied(changes, before);
    if (early) early = all(early);
    else if (changes.length > 0) saved.change(all);
    update();
  };
  /**
   * What gives the dictionaries without an entry one, so that all keep their order.
   * One that has replaced another gives it to that, whose file still has to go: the
   * other tabs and a start take the one without an entry for the newer one.
   */
  const missingEntries = () =>
    resolved()
      .filter(({ entry }) => !entry)
      .map((one) => imported(idsOf(one)[0]!));
  /** The dictionaries that a page has left without an entry of their own. */
  const interrupted = () =>
    resolved().filter(
      ({ id, entry, replaced }) =>
        !replacements.all().has(id) && (!entry || replaced.length > 0),
    );
  /** All ids of one that is listed; none when it is not. */
  const idsOfListed = (id: string) =>
    resolved()
      .filter((one) => one.id === id)
      .flatMap(idsOf);

  return {
    list: shown.list,
    enabled: shown.enabled,
    update,
    start(stored) {
      const before = resolved();
      early = null;
      const known = saved.entries().map(({ id }) => id);
      shown.putFirst([
        ...known,
        ...[...stored.dictionaries, ...stored.damaged].map(({ id }) => id),
      ]);
      pool.opened(stored);
      change(
        ...before.flatMap((one) => {
          const ids = idsOf(one);
          return [
            ...(ids.some((id) => known.includes(id))
              ? []
              : [imported(ids[0]!)]),
            ...(one.entry?.enabled === false ? [enabledAs(ids, false)] : []),
            ...(one.entry?.damaged ? [foundDamaged(ids)] : []),
          ];
        }),
      );
      return Array.from(replacements.all().keys());
    },
    changes: pool.changes,
    takeOver(stored) {
      pool.takeOver(stored);
      const { dictionaries, damaged } = pool.state();
      replacements.keepOnly([...dictionaries.map(({ id }) => id), ...damaged]);
      show(true);
    },
    needsRepair: () => interrupted().length > 0,
    repair() {
      for (const { id, replaced } of interrupted()) {
        if (replaced.length > 0) replacements.add(id, replaced);
      }
      change(...missingEntries());
      return Array.from(replacements.all().keys());
    },
    imported(dictionary, olders) {
      pool.imported(dictionary, olders);
      onPoolChanged();
      if (olders.length > 0) replacements.add(dictionary.id, olders);
      change(...missingEntries());
    },
    finishReplacing: replacements.finish,
    changeEntry(id, changeOf) {
      change(...missingEntries(), changeOf(idsOfListed(id)));
    },
    order(ids) {
      change(...missingEntries(), ordered(ids.flatMap(idsOfListed)));
    },
    async remove(id, started) {
      const ids = idsOfListed(id);
      // What it has replaced goes too, whichever tab has done that: it would come back
      // in its place.
      const olders = ids.filter((one) => one !== id);
      if (olders.length > 0) replacements.add(id, olders);
      removing.add(id);
      update();
      try {
        await started;
        await replacements.finish(id);
        // The file goes first. When that fails or the page closes meanwhile, a later
        // visit has the dictionary in its place and as enabled as it was, or only an
        // entry too many. A file without its entry would come back last and enabled.
        await deleteFile(id);
      } catch (cause) {
        removing.delete(id);
        update();
        throw cause;
      }
      removing.delete(id);
      change(removed(ids));
    },
  };
}
