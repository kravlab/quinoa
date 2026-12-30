// How the dictionary Workers of several tabs find and call each other (DICT-2).
// Each has an id of its own, and one of them owns the pool.
import type { Request } from "./dictionary-protocol.ts";

/** What goes over the channel that all of them have in common. */
export type Announcement =
  /** The question who owns the pool. */
  | { readonly type: "who" }
  /** The one with this id does, has it open and answers calls. */
  | { readonly type: "owner"; readonly id: string };

/** A call of another tab's page, sent to the owner, who sends a Reply to `from`. */
export interface ForwardedCall {
  readonly from: string;
  readonly request: Request;
}

/** The names of the locks and channels for one pool. */
export interface TabNames {
  /** The lock that the owner of the pool holds. */
  readonly ownerLock: string;
  /**
   * The lock that the Worker with this id holds before anybody hears of it and as
   * long as it lives. Whoever is granted it as well knows that that one is gone.
   */
  lifeLock(id: string): string;
  /** The channel for every Announcement. */
  readonly everyone: string;
  /**
   * The channel to the Worker with this id. Only that one listens to it, so that
   * files and articles are not copied into every tab.
   */
  inbox(id: string): string;
}

/** The names for the pool that SQLite knows as `poolName`. */
export const tabNames = (poolName: string): TabNames => ({
  ownerLock: `${poolName}: owner`,
  lifeLock: (id) => `${poolName}: life of ${id}`,
  everyone: `${poolName}: everyone`,
  inbox: (id) => `${poolName}: to ${id}`,
});
