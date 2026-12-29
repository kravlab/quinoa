// What this tab and the others tell each other about the dictionaries: that they have
// changed (STORE-23), and which imports wait or run (DICT-33).
import type { OtherTabs, SharedImport } from "../other-tabs.ts";
import type { RunningImportRow } from "./dictionary-list.ts";

/** The exchange with the other tabs. */
export interface TabExchange {
  /** Has the other tabs read again what this one has changed (STORE-23). */
  tellChanged(): void;
  /** Tells the other tabs which imports of this one wait or run now. */
  tellImports(): void;
  /** The rows of the imports of the other tabs, those that were heard of first first. */
  importRows(): readonly RunningImportRow[];
  /**
   * Whether another tab imports the dictionary with this id, as far as a reading that
   * runs now can know: the pool can have it for a moment, also when the import is
   * cancelled in the end.
   */
  isUnfinished(id: string): boolean;
  /**
   * To be called whenever the pool is about to be asked what it holds. Gives the ids of
   * the imports whose end this reading has to tell of: the pool may not have ended them
   * yet, as when it has not noticed that their tab has closed.
   */
  readingBegins(): readonly string[];
  /**
   * Has the tab that imports the dictionary with this id cancel that; does nothing
   * when no other tab does.
   */
  cancelImport(id: string): void;
}

/** An import of another tab. */
interface OtherImport {
  /** The tab that imports. */
  readonly from: string;
  readonly row: RunningImportRow;
  /**
   * Whether that tab still lists it ("listed"); if not, whether a reading that tells
   * what has come of it has yet to begin ("ended") or has begun ("read").
   */
  readonly state: "listed" | "ended" | "read";
}

/** The exchange over `otherTabs`, to which nothing else listens. */
export function createTabExchange({
  otherTabs,
  ownImports,
  cancelOwnImport,
  readAgain,
  onRowsChanged,
}: {
  otherTabs: OtherTabs;
  /** The imports of this tab that wait or run now, in their order. */
  ownImports: () => readonly SharedImport[];
  /** Cancels the import with this id if it is one of this tab, as the user does. */
  cancelOwnImport: (id: string) => void;
  /**
   * Reads what the other tabs have changed, and resolves once this tab lists it; it
   * never rejects.
   */
  readAgain: () => Promise<unknown>;
  /** Told when `importRows` has changed. */
  onRowsChanged: () => void;
}): TabExchange {
  /** The imports of the other tabs by the ids of their dictionaries. */
  const imports = new Map<string, OtherImport>();

  /** Tells the other tabs which imports of this one wait or run now. */
  const tellImports = () =>
    otherTabs.send({ type: "imports", imports: ownImports() });
  /**
   * Lists what the tab `from` imports now. The rows of what it does not import any more
   * go only once it is known what has come of them, so that an import that has
   * succeeded does not vanish in between.
   */
  const take = async (from: string, now: readonly SharedImport[]) => {
    const ended = Array.from(imports).filter(
      ([id, one]) =>
        one.from === from &&
        one.state === "listed" &&
        !now.some((it) => it.id === id),
    );
    for (const [id, one] of ended) imports.set(id, { ...one, state: "ended" });
    for (const one of now) {
      const before = imports.get(one.id)?.row;
      // What stays as it is stays the same object, so that nobody is told of it.
      const row =
        before?.progress === one.progress
          ? before
          : ({ ...one, state: "importing" } as const);
      imports.set(one.id, { from, row, state: "listed" });
    }
    onRowsChanged();
    if (ended.length === 0) return;
    await readAgain();
    for (const [id] of ended) imports.delete(id);
    onRowsChanged();
  };

  otherTabs.listen({
    message(message, from) {
      switch (message.type) {
        case "dictionaries-changed":
          return void readAgain();
        case "imports":
          return void take(from, message.imports);
        case "imports-wanted":
          if (ownImports().length > 0) tellImports();
          return;
        case "cancel-import":
          return cancelOwnImport(message.dictionary);
      }
    },
    closed: (from) => void take(from, []),
  });
  // For the imports that have begun before this tab was opened.
  otherTabs.send({ type: "imports-wanted" });

  return {
    tellChanged: () => otherTabs.send({ type: "dictionaries-changed" }),
    tellImports,
    importRows: () => Array.from(imports.values(), ({ row }) => row),
    isUnfinished(id) {
      const found = imports.get(id);
      return !!found && found.state !== "read";
    },
    readingBegins() {
      const ended = Array.from(imports).filter(
        ([, { state }]) => state === "ended",
      );
      for (const [id, one] of ended) imports.set(id, { ...one, state: "read" });
      return ended.map(([id]) => id);
    },
    cancelImport(id) {
      if (imports.get(id)?.state === "listed") {
        otherTabs.send({ type: "cancel-import", dictionary: id });
      }
    },
  };
}
