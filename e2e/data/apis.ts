// The APIs of ERR-19, written from the specification and not from the code that
// detects them, so that a wrong detection cannot agree with itself.
import {
  removeFromPages,
  removeLegacyEncodings,
  removeSyncAccessHandle,
  type Removal,
} from "../fixtures/api-removal.ts";

/** One API and how to get a browser without it. */
export interface ApiRemoval {
  api: string;
  remove: Removal;
}

/** Without any one of these the app must not start. */
export const REQUIRED_APIS: ApiRemoval[] = [
  { api: "WebAssembly", remove: removeFromPages("WebAssembly") },
  { api: "Worker", remove: removeFromPages("Worker") },
  {
    api: "navigator.storage.getDirectory",
    remove: removeFromPages("navigator.storage.getDirectory"),
  },
  { api: "createSyncAccessHandle", remove: removeSyncAccessHandle },
  { api: "navigator.locks", remove: removeFromPages("navigator.locks") },
  { api: "BroadcastChannel", remove: removeFromPages("BroadcastChannel") },
  { api: "indexedDB", remove: removeFromPages("indexedDB") },
  {
    api: "crypto.subtle.digest",
    remove: removeFromPages("crypto.subtle.digest"),
  },
  { api: "crypto.randomUUID", remove: removeFromPages("crypto.randomUUID") },
  {
    api: "navigator.storage.estimate",
    remove: removeFromPages("navigator.storage.estimate"),
  },
  {
    api: "navigator.storage.persist",
    remove: removeFromPages("navigator.storage.persist"),
  },
  { api: "TextDecoder of a legacy label", remove: removeLegacyEncodings },
  {
    api: "navigator.serviceWorker",
    remove: removeFromPages("navigator.serviceWorker"),
  },
];

/** The app has another way, or hides a control, without any of these. */
export const OPTIONAL_APIS: ApiRemoval[] = [
  {
    api: "showOpenFilePicker",
    remove: removeFromPages("showOpenFilePicker"),
  },
  {
    api: "the Fullscreen API",
    remove: removeFromPages(
      "Element.prototype.requestFullscreen",
      "Document.prototype.exitFullscreen",
      "Document.prototype.fullscreenEnabled",
    ),
  },
  {
    api: "beforeinstallprompt",
    remove: removeFromPages("onbeforeinstallprompt"),
  },
];
