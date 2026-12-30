// The one way core reloads the page, whatever the reason (ERR-15, BUILD-13 to
// BUILD-15).
import type { AppUpdates } from "./app-updates.ts";
import type { Clock } from "./clock.ts";
import { UNEXPECTED_ERROR } from "./codes.ts";
import type { ReloadCause, ReloadMemory } from "./reload-memory.ts";
import type { Reporter } from "./reporter.ts";
import { within } from "./within.ts";

/** How long a reload waits for the last write. */
const LONGEST_SAVE_MS = 1000;

/** How long it then waits for a new version of the app to take over. */
const LONGEST_TAKEOVER_MS = 3000;

/** Reloads the page. */
export interface Reloading {
  /**
   * Saves the open session, lets a new version of the app take over if one waits
   * (BUILD-13), and reloads once both have ended, in success or not (ERR-15).
   * Neither can keep the page from reloading when it hangs. `beforeReload` runs
   * between the two. A call once a reload has begun starts no second one, but its
   * `beforeReload` still runs, as soon as the save under way has ended or had its
   * 1 s: another tab may be waiting for the storage (BUILD-14).
   */
  reload(beforeReload?: () => void): Promise<void>;
  /**
   * The same for a cause that the new page may meet again. Returns whether the
   * page reloads: false when it has done so for this cause already, which it then
   * has to live with.
   */
  reloadOnce(cause: ReloadCause): boolean;
  /**
   * Call it each time a new version of the app has taken over. The page reloads as by
   * `reload`, and once more when it had been told to before the takeover but still
   * lives: the browser may have lost that reload with the old version (BUILD-13).
   * That one too saves the open session first and waits 1 s at most for it.
   */
  takenOver(): void;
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
  /** Is called again when the page still lives after it and has to reload once more. */
  reloadPage: () => void;
}): Reloading {
  /** Whether a reload has begun, which nothing takes back. */
  let leaving = false;
  /** Whether the page has been told to reload, which it may outlive for a moment. */
  let reloadRequested = false;
  /**
   * Ends once the last save for a reload has ended or had its 1 s; undefined while
   * there was no session to save.
   */
  let saved: Promise<unknown> | undefined;
  /**
   * Saves the open session, if there is one, and gives what ends once that save has
   * ended or had its 1 s; undefined without a session.
   */
  const saveInTime = () => {
    const saving = save();
    if (!saving) return undefined;
    saved = within(clock, LONGEST_SAVE_MS, saving);
    return saved;
  };
  /**
   * Lets a new version of the app take over, if one waits: the page would come back
   * with the old one otherwise (BUILD-13). It never rejects.
   */
  const takeNewVersion = () =>
    appUpdates
      .activate()
      .catch((cause) => reporter.logOnly(UNEXPECTED_ERROR, cause));
  /** Saves, lets a new version take over and reloads the page, each wait bounded. */
  const reload: Reloading["reload"] = async (beforeReload) => {
    if (leaving) {
      // The storage must not wait for a takeover that is still awaited (BUILD-14).
      await saved;
      beforeReload?.();
      return;
    }
    leaving = true;
    const saving = saveInTime();
    if (saving) await saving;
    beforeReload?.();
    await within(clock, LONGEST_TAKEOVER_MS, takeNewVersion());
    reloadRequested = true;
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
    takenOver() {
      if (!reloadRequested) return void reload();
      // The video may have played on since the save before the reload (BUILD-13).
      const saving = saveInTime();
      if (saving) void saving.then(() => reloadPage());
      else reloadPage();
    },
    begun: () => leaving,
    started() {
      void appUpdates
        .startedReplaced()
        // Taken for not replaced; `followNewVersions` logs why.
        .catch(() => false)
        .then((replaced) => {
          // The page that comes next must know why it does.
          if (!replaced && !leaving) memory.clear();
        });
    },
  };
}
