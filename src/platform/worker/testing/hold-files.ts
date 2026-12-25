// Entry of a Worker for the tests that holds every file of a pool, as another tab
// that has the pool open does: only a Worker can. It asks again until it gets
// them, as the browser frees the files of a Worker that has ended a moment later.

/** How long it asks before it gives up. */
const PATIENCE_MS = 5000;

const handles: FileSystemSyncAccessHandle[] = [];

/** Closes every file that is held. */
function release(): void {
  for (const handle of handles.splice(0)) handle.close();
}

/** Holds every file of the pool in this directory, or throws and holds none. */
async function hold(name: string): Promise<void> {
  const root = await navigator.storage.getDirectory();
  const directory = await root.getDirectoryHandle(name);
  const files = await directory.getDirectoryHandle(".opaque");
  for await (const file of files.values()) {
    if (!(file instanceof FileSystemFileHandle)) continue;
    handles.push(await file.createSyncAccessHandle());
  }
}

/** Holds them as soon as nobody else does. */
async function holdSoon(name: string): Promise<void> {
  const until = performance.now() + PATIENCE_MS;
  for (;;) {
    try {
      return await hold(name);
    } catch (cause) {
      release();
      const { name: failure } = cause as DOMException;
      // There is no pool yet, so nobody has it.
      if (failure === "NotFoundError") return;
      if (failure !== "NoModificationAllowedError") throw cause;
      if (performance.now() > until) throw cause;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
}

addEventListener("message", async ({ data }: MessageEvent<string | null>) => {
  // The name of the directory to hold, or null to let go of it.
  if (data === null) release();
  else await holdSoon(data);
  postMessage(null);
});
