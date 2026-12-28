// Entry of a Worker for the tests that is the dictionary Worker, but in which an
// error goes uncaught outside of every call when the page asks for it.
import "../dictionary-worker.ts";
import type { LateError } from "./late-error.ts";

const channel = new BroadcastChannel("late-errors");
channel.addEventListener("message", ({ data }: MessageEvent<LateError>) => {
  if (data === "trap") throw new WebAssembly.RuntimeError("a late trap");
  throw new RangeError("a late error");
});
