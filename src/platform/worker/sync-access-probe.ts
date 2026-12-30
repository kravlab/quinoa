// Entry of a Worker that only reports whether files of OPFS can be opened
// synchronously. The File System Standard exposes createSyncAccessHandle in a
// DedicatedWorker alone, so the page cannot look for it (ERR-19).
postMessage(
  typeof globalThis.FileSystemFileHandle?.prototype.createSyncAccessHandle ===
    "function",
);
