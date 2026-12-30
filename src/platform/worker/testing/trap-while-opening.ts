// Entry of a Worker for the tests that is the dictionary Worker, but in which SQLite
// traps as soon as it opens the file of a dictionary.
import "../dictionary-worker.ts";

const files = FileSystemSyncAccessHandle.prototype;
const { getSize } = files;
/** The files that the pool has taken, for which it asks the size of each once. */
const taken = new WeakSet<FileSystemSyncAccessHandle>();

files.getSize = function () {
  // The pool does not catch what this throws, so that it goes through SQLite.
  if (taken.has(this)) throw new WebAssembly.RuntimeError("A fake trap.");
  taken.add(this);
  return getSize.call(this);
};
