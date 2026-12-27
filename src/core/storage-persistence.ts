// Whether the browser keeps what the app has stored until the user removes it, and
// when it is asked to (STORE-17, STORE-18).
import {
  STORAGE_NOT_PERSISTED,
  UNEXPECTED_ERROR,
  type Report,
} from "./codes.ts";
import type { Notices } from "./notices.ts";
import { createValue, type Observable } from "./observable.ts";
import type { Reporter } from "./reporter.ts";
import type { StorageQuota } from "./storage-quota.ts";

/** What the browser has answered, and the way to ask it again. */
export interface StoragePersistence {
  /**
   * Whether the browser refused and may delete what is stored; false also while
   * no answer is known.
   */
  readonly refused: Observable<boolean>;
  /**
   * Asks again unless storage is known to be persisted; a refusal gives a Notice
   * now. Resolves once the browser has answered, and never rejects.
   */
  askBeforeImport(): Promise<void>;
  /**
   * Asks again in any case, as the browser may answer otherwise for an installed
   * app (BUILD-20); a refusal is only logged. Never rejects.
   */
  askAfterInstallation(): Promise<void>;
}

/** Asks `storageQuota` for persistent storage at once, as at every start. */
export function createStoragePersistence({
  storageQuota,
  reporter,
  notices,
}: {
  storageQuota: StorageQuota;
  reporter: Reporter;
  /** Where the Notices of `reporter` are, to close them. */
  notices: Notices;
}): StoragePersistence {
  const refused = createValue(false);
  /** Whether the browser has granted it, which holds from then on. */
  let granted = false;
  /**
   * Asks the browser once and tells a refusal to `announce`. It never rejects, as
   * nothing may stop because of it.
   */
  const ask = async (announce: (report: Report) => void) => {
    let answer: boolean;
    try {
      answer = await storageQuota.persist();
    } catch (cause) {
      reporter.report(UNEXPECTED_ERROR, cause);
      return;
    }
    // The answer to an earlier question can come after the grant.
    if (granted) return;
    refused.set(!answer);
    if (answer) {
      granted = true;
      // The cause of the Notice is gone (ERR-6).
      notices.closeAll(STORAGE_NOT_PERSISTED.code);
    } else {
      announce(STORAGE_NOT_PERSISTED);
    }
  };
  /** Asks without a Notice for a refusal, which only an import gives (STORE-18). */
  const askQuietly = () => ask((report) => reporter.logOnly(report));
  void askQuietly();
  return {
    refused,
    askAfterInstallation: askQuietly,
    async askBeforeImport() {
      if (!granted) await ask((report) => reporter.report(report));
    },
  };
}
