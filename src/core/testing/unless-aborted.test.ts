// The cancelling of what a fake waits for.
import { describe, expect, it } from "vitest";
import { unlessAborted } from "./unless-aborted.ts";

describe("unlessAborted()", () => {
  it("resolves with the value of the work", async () => {
    const work = Promise.resolve("done");

    await expect(
      unlessAborted(work, new AbortController().signal),
    ).resolves.toBe("done");
  });

  it("rejects with the reason of the signal as soon as it fires", async () => {
    const controller = new AbortController();
    const reason = new Error("cancelled");
    // Work that never ends, so that only the signal can end the wait.
    const result = unlessAborted(new Promise(() => {}), controller.signal);

    controller.abort(reason);

    await expect(result).rejects.toBe(reason);
  });
});
