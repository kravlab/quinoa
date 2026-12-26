// The part of ERR-14 inside a Worker: what nothing there caught.
import type { Reply } from "./dictionary-protocol.ts";
import { toErrorData } from "./error-data.ts";
import { isCrash } from "./is-crash.ts";

/** Sends an error that belongs to no call to the page; one of a crash as such. */
function send(cause: unknown): void {
  const type = isCrash(cause) ? "crashed" : "uncaught";
  const reply: Reply = { type, error: toErrorData(cause) };
  postMessage(reply);
}

/**
 * Sends every uncaught error of this Worker to the page with its stack, for as
 * long as the Worker lives. The browser itself would give the page only the text
 * of an error, and nothing of an unhandled rejection; each event is therefore
 * ended here, so that the page does not hear of the same error twice.
 *
 * Only what is thrown after this call goes this way. An error before it still
 * reaches the page as the `error` event of the Worker, which then means that the
 * Worker did not start.
 */
export function reportUncaughtErrors(): void {
  addEventListener("error", (event) => {
    event.preventDefault();
    send(event.error ?? event.message);
  });
  addEventListener("unhandledrejection", (event) => {
    event.preventDefault();
    send(event.reason);
  });
}
