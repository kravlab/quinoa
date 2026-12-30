// What the opening of a video, tested in app.video-state-lookup.test.ts, never
// does: ask with a signal that has fired already.
import { expect, it } from "vitest";
import { untilAborted } from "./until-aborted.ts";

it("rejects at once with the reason of a signal that has fired", async () => {
  const reason = new Error("given up");
  const never = new Promise<void>(() => {});

  const work = untilAborted(never, AbortSignal.abort(reason));

  await expect(work).rejects.toBe(reason);
}, 1000);
