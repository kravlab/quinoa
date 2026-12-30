// A search in a dictionary that another tab may have removed or replaced without this
// one knowing it yet (POP-13).
import { untilAborted } from "../until-aborted.ts";
import { LookupFailure, type DictionaryStore } from "./dictionary-store.ts";

/**
 * Searches as `store` does. When that does not hold the dictionary, the list is read
 * again first: whoever asked for a dictionary that has gone cancels the search by then
 * (POP-27). One that is still listed is searched once more, and no further time.
 */
export function createFindAgain({
  store,
  readAgain,
}: {
  store: Pick<DictionaryStore, "find">;
  /** Has the list follow the store, and gives whether it could be read. */
  readAgain: () => Promise<boolean>;
}): Pick<DictionaryStore, "find"> {
  return {
    async find(...search) {
      const [, , , signal] = search;
      try {
        return await store.find(...search);
      } catch (cause) {
        const isMissing =
          cause instanceof LookupFailure && cause.reason === "missing";
        if (!isMissing) throw cause;
        const isRead = await untilAborted(readAgain(), signal);
        if (!isRead) throw cause;
        return store.find(...search);
      }
    },
  };
}
