// Holds the files of a pool for the tests, as a tab that has the pool open does.
// The Worker of hold-files.ts and the end-to-end tests share it.

/** A file that is held, until it is closed. */
export interface HeldFile {
  close(): void;
}

/**
 * Holds every file of the pool in the directory `name`, or throws and holds none.
 * Only a Worker can call it. It uses nothing from outside its own body, as the
 * end-to-end tests send its source alone to a Worker of a page.
 */
export async function holdPoolFiles(name: string): Promise<HeldFile[]> {
  // The DOM types, by which the end-to-end tests are checked, have neither.
  type Listed = { values(): AsyncIterable<FileSystemHandle> };
  type Holdable = { createSyncAccessHandle(): Promise<HeldFile> };
  const root = await navigator.storage.getDirectory();
  const directory = await root.getDirectoryHandle(name);
  const files = await directory.getDirectoryHandle(".opaque");
  const held: HeldFile[] = [];
  try {
    for await (const file of (files as unknown as Listed).values()) {
      if (!(file instanceof FileSystemFileHandle)) continue;
      const holdable = file as FileSystemFileHandle & Holdable;
      held.push(await holdable.createSyncAccessHandle());
    }
  } catch (cause) {
    for (const handle of held) handle.close();
    throw cause;
  }
  return held;
}
