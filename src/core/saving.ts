// Opening the storage and writing to it, with what is told about the failures of
// both (STORE-15, STORE-16).
import {
  StorageFullError,
  type AppStorage,
  type Repositories,
} from "./app-storage.ts";
import type { Notices } from "./notices.ts";
import {
  APP_SETTINGS_KEY,
  type AppSettings,
  type LiveRecord,
} from "./records.ts";
import type { Reporter } from "./reporter.ts";

/** The storage once it is open. */
export interface OpenedStorage {
  readonly repositories: Repositories;
  /** The App settings as they were then; null when none were ever written. */
  readonly appSettings: LiveRecord<AppSettings> | null;
}

/** The one way core reaches what it has stored. */
export interface Saving {
  /**
   * null when the storage does not open or the App settings cannot be read: then
   * nothing is saved in this run of the app (STORE-16), as a write could replace
   * what the app has not seen. It never rejects; the failure is reported.
   */
  readonly opened: Promise<OpenedStorage | null>;
  /**
   * Runs `work`, which writes something, once the storage is open; does nothing
   * when nothing is saved. It never rejects: a failure is reported, and the next
   * regular write is the retry (STORE-15).
   */
  write(work: (repositories: Repositories) => Promise<void>): Promise<void>;
}

/** Opens `storage`, whose failures go to `reporter`. */
export function createSaving({
  storage,
  reporter,
  notices,
}: {
  storage: AppStorage;
  reporter: Reporter;
  /** Where the Notices of `reporter` are, to close them. */
  notices: Notices;
}): Saving {
  /** Opens it and reads the App settings. */
  const open = async (): Promise<OpenedStorage | null> => {
    let repositories: Repositories | null = null;
    try {
      repositories = await storage.open();
      const appSettings = await repositories.appSettings.find(APP_SETTINGS_KEY);
      return { repositories, appSettings };
    } catch (cause) {
      // Nobody uses it, and it would hold back a schema upgrade of another tab.
      repositories?.close();
      reporter.report({ code: "store.settings-not-saved", params: {} }, cause);
      return null;
    }
  };
  const opened = open();
  return {
    opened,
    async write(work) {
      const storage = await opened;
      if (!storage) return;
      const attempt = reporter.attempt("store.state-not-saved");
      try {
        await work(storage.repositories);
      } catch (cause) {
        const reason =
          cause instanceof StorageFullError ? "storage-full" : "other";
        reporter.report(
          { code: "store.state-not-saved", params: { reason } },
          cause,
        );
        return;
      }
      // Saving works again, so the cause of the Notice is gone (ERR-6).
      if (attempt.succeeded()) notices.closeAll("store.state-not-saved");
    },
  };
}
