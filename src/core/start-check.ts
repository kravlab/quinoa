// The check of ERR-13: whether this browser has what Quinoa cannot work without.
// Which APIs those are is policy and lives here; how each one is detected needs
// the browser and belongs to the platform.

/**
 * The APIs whose absence blocks start, in the order they are reported (ERR-19).
 * The ids are stable names, so that a missing API can be told apart in code
 * without core knowing the expression that detects it.
 *
 * Optional APIs (showOpenFilePicker, Fullscreen, beforeinstallprompt) are left
 * out on purpose: the app starts without them.
 */
export const REQUIRED_APIS = [
  "web-assembly",
  "worker",
  "opfs-sync-access",
  "web-locks",
  "broadcast-channel",
  "indexed-db",
  "crypto-digest",
  "crypto-random-uuid",
  "storage-estimate",
  "storage-persist",
  "legacy-text-decoder",
  "service-worker",
] as const;

/** The id of one API that blocks start. */
export type RequiredApi = (typeof REQUIRED_APIS)[number];

/** The seam through which core learns what this browser has. */
export interface ApiDetector {
  /**
   * Resolves to false, rather than rejecting, when the API is absent or cannot
   * be used. Asynchronous because probing some of them takes a Worker.
   */
  isAvailable(api: RequiredApi): Promise<boolean>;
}

/**
 * The required APIs this browser lacks, in the order of REQUIRED_APIS; when
 * there are none, the app starts. The probes run concurrently because start
 * waits for all of them.
 */
export async function findMissingApis(
  detector: ApiDetector,
): Promise<RequiredApi[]> {
  const available = await Promise.all(
    REQUIRED_APIS.map((api) => detector.isAvailable(api)),
  );
  return REQUIRED_APIS.filter((_, index) => !available[index]);
}
