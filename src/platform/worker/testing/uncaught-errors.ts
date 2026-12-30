// Entry of a Worker for the tests in which errors go uncaught, as a bug in the
// dictionary Worker would let them: it answers the first call of the page, and
// then throws an error and rejects a promise that nobody handles.
import type { Reply, Request } from "../dictionary-protocol.ts";
import { reportUncaughtErrors } from "../report-uncaught-errors.ts";

addEventListener("message", ({ data: { call } }: MessageEvent<Request>) => {
  const result = { dictionaries: [], damaged: [] };
  const answer: Reply = { type: "done", call, result };
  postMessage(answer);
  void Promise.reject(new TypeError("nobody handles this"));
  throw new RangeError("nobody catches this");
});
reportUncaughtErrors();
