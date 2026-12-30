// What the app does about a new version of itself (BUILD-12, BUILD-13).
import type { AppUpdates } from "./app-updates.ts";
import { UNEXPECTED_ERROR } from "./codes.ts";
import type { Notices } from "./notices.ts";
import { read, type Observable } from "./observable.ts";
import type { PlaybackSession } from "./player.ts";
import type { Reloading } from "./reloading.ts";
import type { Reporter } from "./reporter.ts";

/**
 * Tells the user about a version that waits, and whether a video is open that will
 * have to be picked again after the reload, and reloads the page once a new version
 * has taken over, whichever tab asked for it. For as long as the page lives.
 */
export function followNewVersions({
  appUpdates,
  playbackSession,
  reporter,
  notices,
  reloading,
}: {
  appUpdates: AppUpdates;
  /** null while no video is open. */
  playbackSession: Observable<PlaybackSession | null>;
  reporter: Reporter;
  /** Where the Notices of `reporter` are, to change them. */
  notices: Notices;
  reloading: Pick<Reloading, "takenOver" | "reloadOnce">;
}): void {
  /** Read each time the Notice is made or changed, as a video may open meanwhile. */
  const params = () => ({ videoOpen: read(playbackSession) !== null });
  appUpdates.waiting.subscribe((waiting) => {
    if (waiting) {
      reporter.report({ code: "build.new-version", params: params() });
    }
  });
  // A Notice that the user has closed is not there to be changed.
  playbackSession.subscribe(() =>
    notices.update("build.new-version", params()),
  );
  // In the tab that asked for it, the reload has begun already: `takenOver` repeats
  // it only when the page had been told to reload before the takeover.
  appUpdates.onTakenOver(() => reloading.takenOver());
  // The page got the old version just before the takeover, which it did not hear of.
  void appUpdates.startedReplaced().then(
    (replaced) => {
      if (!replaced || reloading.reloadOnce("replaced-version")) return;
      // The reload has not helped, and one more would not either (BUILD-15).
      reporter.report(
        UNEXPECTED_ERROR,
        new Error("The page is still of a replaced version."),
      );
    },
    // The page is taken for not replaced, and this is the one entry about it.
    (cause) => reporter.logOnly(UNEXPECTED_ERROR, cause),
  );
}
