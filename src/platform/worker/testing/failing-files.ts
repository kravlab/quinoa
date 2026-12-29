// Entry of a Worker for the tests that is the dictionary Worker, but whose files
// fail from the moment on that the page asks for it.
import "../dictionary-worker.ts";
import type { FileFailure } from "./file-failure.ts";

const files = FileSystemSyncAccessHandle.prototype;

const channel = new BroadcastChannel("failing-files");
channel.addEventListener("message", ({ data }: MessageEvent<FileFailure>) => {
  if (data === "read") {
    files.read = () => {
      throw new DOMException("A fake failure.", "NotReadableError");
    };
  } else if (data === "write") {
    files.write = () => {
      throw new DOMException("A fake failure.", "InvalidStateError");
    };
  } else if (data === "truncate") {
    files.truncate = () => {
      throw new DOMException("A fake failure.", "InvalidStateError");
    };
  } else {
    // The pool does not catch what this throws, so that it goes through SQLite.
    files.getSize = () => {
      throw new WebAssembly.RuntimeError("A fake trap.");
    };
  }
  // Tells the page that they fail by now.
  channel.postMessage(null);
});
