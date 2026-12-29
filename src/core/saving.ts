// Opening the storage and writing to it, with what is told about the failures of
// both (STORE-15, STORE-16).
import {
  NewerDataError,
  StorageFullError,
  type AppStorage,
  type Repositories,
} from "./app-storage.ts";
import type { Clock } from "./clock.ts";
import type { Notices } from "./notices.ts";
import {
  APP_SETTINGS_KEY,
  DICTIONARY_LIST_KEY,
  type AppSettings,
  type DictionaryListContent,
  type LiveRecord,
} from "./records.ts";
import type { Reloading } from "./reloading.ts";
import type { Reporter } from "./reporter.ts";

/**
 * How long another tab may hold the storage back before the user is asked to
 * close it: most tabs leave by themselves (BUILD-14, BUILD-16).
 */
const LONGEST_BLOCK_MS = 3000;

/** The storage once it is open. */
export interface OpenedStorage {
  readonly repositories: Repositories;
  /** The App settings as they were then; null when none were ever written. */
  readonly appSettings: LiveRecord<AppSettings> | null;
  /** The Dictionary list in the same way. */
  readonly dictionaryList: LiveRecord<DictionaryListContent> | null;
}

/** The one way core reaches what it has stored. */
export interface Saving {
  /**
   * null when the storage does not open, or the App settings or the Dictionary list
   * cannot be read: then nothing is saved in this run of the app (STORE-16), as a
   * write could replace what the app has not seen. It never rejects; the failure is
   * reported.
   */
  readonly opened: Promise<OpenedStorage | null>;
  /**
   * Runs `work`, which writes something, once the storage is open; does nothing
   * when nothing is saved, or once a newer version of the app has the storage
   * (BUILD-14). It never rejects: a failure is reported, and the next
   * regular write is the retry (STORE-15).
   */
  write(work: (repositories: Repositories) => Promise<void>): Promise<void>;
  /**
   * Runs `work`, which reads something, once the storage is open; gives null when
   * nothing is saved, or once a newer version of the app has the storage. Rejects
   * as `work` does, so that the caller says what a failure means.
   */
  read<Result>(
    work: (repositories: Repositories) => Promise<Result>,
  ): Promise<Result | null>;
}

/** Opens `storage`, whose failures go to `reporter`. */
export function createSaving({
  storage,
  reporter,
  notices,
  clock,
  reloading,
}: {
  storage: AppStorage;
  reporter: Reporter;
  /** Where the Notices of `reporter` are, to close them. */
  notices: Notices;
  clock: Clock;
  /** Lets this tab go on with another version of the app. */
  reloading: Pick<Reloading, "reload" | "reloadOnce">;
}): Saving {
  /**
   * Whether the storage was left to a newer version. The page lives on for a
   * moment and may still want to write, which is no failure.
   */
  let givenUp = false;
  /** Opens it, and asks the user for help while another tab blocks that. */
  const connect = async (onNewerVersion: () => void) => {
    let stopWaiting: (() => void) | undefined;
    try {
      return await storage.open({
        onNewerVersion,
        onBlocked() {
          stopWaiting ??= clock.after(LONGEST_BLOCK_MS, () =>
            reporter.report({ code: "build.close-other-windows", params: {} }),
          );
        },
      });
    } finally {
      // However it has ended, no other tab blocks it now (ERR-20).
      stopWaiting?.();
      notices.closeAll("build.close-other-windows");
    }
  };
  /** Opens it and reads the App settings and the Dictionary list. */
  const open = async (): Promise<OpenedStorage | null> => {
    let repositories: Repositories | null = null;
    /** Lets the newer version have the storage once all is saved (BUILD-14). */
    const onNewerVersion = () =>
      void reloading.reload(() => {
        givenUp = true;
        repositories?.close();
      });
    try {
      repositories = await connect(onNewerVersion);
      const [appSettings, dictionaryList] = await Promise.all([
        repositories.appSettings.find(APP_SETTINGS_KEY),
        repositories.dictionaryList.find(DICTIONARY_LIST_KEY),
      ]);
      return { repositories, appSettings, dictionaryList };
    } catch (cause) {
      // Nobody uses it, and it would hold back a schema upgrade of another tab.
      repositories?.close();
      const report = { code: "store.settings-not-saved", params: {} } as const;
      const reloads =
        cause instanceof NewerDataError && reloading.reloadOnce("newer-data");
      // The page that comes next is told, if that one cannot save either.
      if (reloads) reporter.logOnly(report, cause);
      else reporter.report(report, cause);
      return null;
    }
  };
  const opened = open();
  return {
    opened,
    async write(work) {
      const storage = await opened;
      if (!storage || givenUp) return;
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
    async read(work) {
      const storage = await opened;
      return storage && !givenUp ? work(storage.repositories) : null;
    },
  };
}
