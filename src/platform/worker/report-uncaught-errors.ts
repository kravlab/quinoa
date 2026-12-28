// The part of ERR-14 inside a Worker: what nothing there caught.
import type { Reply } from "./dictionary-protocol.ts";
import { toErrorData, type ErrorData } from "./error-data.ts";
import { isCrash } from "./is-crash.ts";

/** Sends one message to the page. */
const toPage = (reply: Reply) => postMessage(reply);

/**
 * Sends every uncaught error of this Worker to the page with its stack, for as
 * long as the Worker lives. The browser itself would give the page only the text
 * of an error, and nothing of an unhandled rejection; each event is therefore
 * ended here, so that the page does not hear of the same error twice. That of a
 * crash goes to `crash` instead, which by default tells the page of it as such.
 *
 * Only what is thrown after this call goes this way. An error before it still
 * reaches the page as the `error` event of the Worker, which then means that the
 * Worker did not start.
 */
export function reportUncaughtErrors(
  crash = (error: ErrorData) => toPage({ type: "crashed", error }),
): void {
  /** Reports what either event caught, as a crash or as a bug. */
  const send = (cause: unknown) => {
    const error = toErrorData(cause);
    if (isCrash(cause)) crash(error);
    else toPage({ type: "uncaught", error });
  };
  addEventListener("error", (event) => {
    event.preventDefault();
    send(event.error ?? event.message);
  });
  addEventListener("unhandledrejection", (event) => {
    event.preventDefault();
    send(event.reason);
  });
}
