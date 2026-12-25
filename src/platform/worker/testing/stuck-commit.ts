// Entry of a Worker for the tests that is the dictionary Worker, but gets stuck in
// the middle of the first COMMIT, so that the page can go away right there.
import "../dictionary-worker.ts";

/** Where page 1 of SQLite is in a file of the pool, after the name of the file. */
const PAGE_1 = 4096;

const { write } = FileSystemSyncAccessHandle.prototype;

/**
 * Writes as the browser does. SQLite writes page 1 first of all pages of a small
 * COMMIT: after it this tells the page, on a channel, and never returns.
 */
FileSystemSyncAccessHandle.prototype.write = function (buffer, options) {
  const written = write.call(this, buffer, options);
  if (options?.at === PAGE_1) {
    new BroadcastChannel("stuck-commit").postMessage(null);
    for (;;);
  }
  return written;
};
