// Real files for the tests, in the origin private file system: the page can make
// them itself, and their handles are the ones a file dialog gives.
import { onTestFinished } from "vitest";

/** A new empty directory that is removed when the running test ends. */
export async function temporaryDirectory(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  const name = crypto.randomUUID();
  onTestFinished(() => root.removeEntry(name, { recursive: true }));
  return root.getDirectoryHandle(name, { create: true });
}

/** Writes one file into `directory`, replacing what is there. */
export async function writeFile(
  directory: FileSystemDirectoryHandle,
  name: string,
  content: BlobPart,
): Promise<FileSystemFileHandle> {
  const handle = await directory.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(new Blob([content]));
  await writable.close();
  return handle;
}
