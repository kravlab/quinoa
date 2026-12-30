// Entry of a Worker for the tests in which SQLite traps outside of a call: it
// answers the first call of the page, and then lets the error of a trap go uncaught.
import type { Reply, Request } from "../dictionary-protocol.ts";
import { reportUncaughtErrors } from "../report-uncaught-errors.ts";

addEventListener(
  "message",
  ({ data: { call } }: MessageEvent<Request>) => {
    const result = { dictionaries: [], damaged: [] };
    const answer: Reply = { type: "done", call, result };
    postMessage(answer);
    throw new WebAssembly.RuntimeError("nobody catches this trap");
  },
  { once: true },
);
reportUncaughtErrors();
