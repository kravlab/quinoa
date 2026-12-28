// Entry of a Worker for the tests that is the dictionary Worker, but that tells the
// page, on a channel and by an id of its own, of each file of a pool that it opens.
import "../dictionary-worker.ts";

const id = crypto.randomUUID();
const channel = new BroadcastChannel("telling-files");
const files = FileSystemFileHandle.prototype;
const { createSyncAccessHandle } = files;

files.createSyncAccessHandle = function () {
  channel.postMessage(id);
  return createSyncAccessHandle.call(this);
};
