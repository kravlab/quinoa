// The one way core reloads the page, whatever the reason (ERR-15, BUILD-13 to
// BUILD-15).
import type { AppUpdates } from "./app-updates.ts";
import type { Clock } from "./clock.ts";
import { UNEXPECTED_ERROR } from "./codes.ts";
import type { ReloadMemory } from "./reload-memory.ts";
import type { Reporter } from "./reporter.ts";
import { within } from "./within.ts";

/** How long a reload waits for the last write. */
const LONGEST_SAVE_MS = 1000;

/** How long it then waits for a new version of the app to take over. */
const LONGEST_TAKEOVER_MS = 3000;

/**
 * What can come back after the reload that it causes, and could so reload the page
 * forever (BUILD-15): data that a newer version of the app has written, a file of the
 * app that cannot be loaded, and a page of a version that was replaced before it
 * started.
 */
export type ReloadCause = "newer-data" | "missing-file" | "replaced-version";

/** Reloads the page. */
export interface Reloading {
  /**
   * Saves the open session, lets a new version of the app take over if one waits
   * (BUILD-13), and reloads once both have ended, in success or not (ERR-15).
   * Neither can keep the page from reloading when it hangs. `beforeReload` runs
   * between the two. Does nothing once a reload has begun, not even
   * `beforeReload`: the page is about to go anyway.
   */
  reload(beforeReload?: () => void): Promise<void>;
  /**
   * The same for a cause that the new page may meet again. Returns whether the
   * page reloads: false when it has done so for this cause already, which it then
   * has to live with.
   */
  reloadOnce(cause: ReloadCause): boolean;
  /** Whether a reload has begun: the page may still live for some seconds. */
  begun(): boolean;
  /**
   * Call it when the app has started well: every cause may reload it again. Does
   * nothing once a reload has begun, nor in a page of a replaced version, which would
   * else reload at every start.
   */
  started(): void;
}

/** Reloads with `reloadPage`. */
export function createReloading({
  clock,
  memory,
  save,
  appUpdates,
  reporter,
  reloadPage,
}: {
  clock: Clock;
  /** Knows the causes that this tab has reloaded for. */
  memory: ReloadMemory;
  /**
   * Saves the open session, if there is one. It never rejects, and gives nothing
   * without a session, so that the page then reloads at once.
   */
  save: () => Promise<void> | undefined;
  appUpdates: Pick<AppUpdates, "activate" | "startedReplaced">;
  /** Hears of a takeover that failed, which does not keep the page. */
  reporter: Pick<Reporter, "logOnly">;
  reloadPage: () => void;
}): Reloading {
  /** Whether a reload has begun, which nothing takes back. */
  let leaving = false;
  /**
   * Lets a new version of the app take over, if one waits: the page would come back
   * with the old one otherwise (BUILD-13). It never rejects.
   */
  const takeNewVersion = () =>
    appUpdates
      .activate()
      .catch((cause) => reporter.logOnly(UNEXPECTED_ERROR, cause));
  const reload: Reloading["reload"] = async (beforeReload) => {
    if (leaving) return;
    leaving = true;
    const saving = save();
    if (saving) await within(clock, LONGEST_SAVE_MS, saving);
    beforeReload?.();
    await within(clock, LONGEST_TAKEOVER_MS, takeNewVersion());
    reloadPage();
  };
  return {
    reload,
    reloadOnce(cause) {
      // Not noted, as the page is reloading for another reason.
      if (leaving) return true;
      if (!memory.note(cause)) return false;
      void reload();
      return true;
    },
    begun: () => leaving,
    started() {
      void appUpdates.startedReplaced().then((replaced) => {
        // The page that comes next must know why it does.
        if (!replaced && !leaving) memory.clear();
      });
    },
  };
}
