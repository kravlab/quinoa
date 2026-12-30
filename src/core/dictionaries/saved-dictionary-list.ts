// The Dictionary list as this tab knows and changes it (STORE-21, STORE-22).
import type { Clock } from "../clock.ts";
import type { IdGenerator } from "../id-generator.ts";
import { liveRecord } from "../live-record.ts";
import { DICTIONARY_LIST_KEY } from "../records.ts";
import type { Saving } from "../saving.ts";
import {
  applied,
  isSameEntries,
  type Entries,
  type EntriesChange,
} from "./dictionary-entries.ts";

/** The stored Dictionary list with the changes of this tab. */
export interface SavedDictionaryList {
  /** Resolves once it is known what is stored; it never rejects. */
  readonly atStart: Promise<void>;
  /** The entries as they are known now, with every change of this tab. */
  entries(): Entries;
  /** Makes a change, which holds in this tab at once, and writes it (STORE-10). */
  change(change: EntriesChange): void;
  /**
   * Reads what is stored now and gives what takes that over, without the changes of
   * this tab, which stay on top (STORE-24). That does nothing and gives false when a
   * write has ended meanwhile, as what was read may be older. Rejects when it cannot be
   * read.
   */
  read(): Promise<() => boolean>;
}

/** The Dictionary list that `saving` has stored, as soon as it has read it. */
export function createSavedDictionaryList({
  saving,
  clock,
  idGenerator,
  onWritten,
}: {
  saving: Saving;
  clock: Clock;
  idGenerator: IdGenerator;
  /**
   * Told when changes of this tab are stored, so that the others can read them, and
   * whether another tab has changed the list too, which only `read` takes over.
   */
  onWritten: (isChangedByOthers: boolean) => void;
}): SavedDictionaryList {
  /** What was stored when it was read last, with what this tab has written since. */
  let stored: Entries = [];
  /** The changes of this tab that are not saved yet, oldest first. */
  let unsaved: readonly EntriesChange[] = [];
  const atStart = saving.opened.then((storage) => {
    stored = storage?.dictionaryList?.content.dictionaries ?? [];
  });

  /** Whether a change was made since the last write began, so that it needs one. */
  let isWriteDue = false;
  let isWriting = false;
  /** How many writes have succeeded. */
  let written = 0;
  /**
   * Writes every change that is not saved, on top of what is stored then. A failure
   * leaves them to the next write (STORE-24).
   */
  const write = () =>
    saving.write(async ({ dictionaryList }) => {
      isWriteDue = false;
      const changes = unsaved;
      const { content } = await dictionaryList.update(
        DICTIONARY_LIST_KEY,
        (current) =>
          liveRecord(clock, {
            id: current?.id ?? idGenerator.newId(),
            key: DICTIONARY_LIST_KEY,
            content: {
              dictionaries: applied(
                changes,
                current?.content.dictionaries ?? [],
              ),
            },
          }),
      );
      // Not what others have changed besides: what they have done to the files is not
      // known yet, and belongs to it.
      stored = applied(changes, stored);
      // What was added meanwhile is behind them.
      unsaved = unsaved.slice(changes.length);
      written += 1;
      onWritten(!isSameEntries(content.dictionaries, stored));
    });
  /**
   * Writes as long as changes are made, one write at a time, so that none of them is
   * applied twice.
   */
  const writeWhileDue = async () => {
    if (isWriting) return;
    isWriting = true;
    while (isWriteDue) {
      // Here too, as nothing runs when nothing can be saved (STORE-16).
      isWriteDue = false;
      await write();
    }
    isWriting = false;
  };

  return {
    atStart,
    entries: () => applied(unsaved, stored),
    change(change) {
      unsaved = [...unsaved, change];
      isWriteDue = true;
      void writeWhileDue();
    },
    async read() {
      const before = written;
      const entries = await saving.read(async ({ dictionaryList }) => {
        const record = await dictionaryList.find(DICTIONARY_LIST_KEY);
        return record?.content.dictionaries ?? [];
      });
      return () => {
        if (written !== before) return false;
        if (entries) stored = entries;
        return true;
      };
    },
  };
}
