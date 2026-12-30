// How the benchmark page follows the storage of an import (QA-19, DICT-28).
import { describe, expect, it } from "vitest";

import { growthWhile } from "../../benchmarks/storage.ts";

/**
 * A work, and the usage that gives `readings` one by one. The work ends with the
 * last reading but one, so that the last one is taken only after the work.
 */
function storageOfWork(readings: readonly number[]) {
  let end!: (result: string) => void;
  const ended = new Promise<string>((resolve) => (end = resolve));
  let read = 0;
  return {
    work: () => ended,
    async usage() {
      const reading = readings[Math.min(read, readings.length - 1)]!;
      read += 1;
      if (read === readings.length - 1) end("done");
      return reading;
    },
  };
}

describe("growthWhile", () => {
  it("gives the peak and the rest above the usage before the work", async () => {
    const { work, usage } = storageOfWork([100, 150, 900, 400]);

    await expect(growthWhile(work, { usage, everyMs: 0 })).resolves.toEqual({
      result: "done",
      peakBytes: 800,
      keptBytes: 300,
    });
  });

  // Growth that is seen only after the work counts for the peak too.
  it("takes the usage after the work as the peak when it is the highest", async () => {
    const { work, usage } = storageOfWork([100, 150, 700]);

    await expect(growthWhile(work, { usage, everyMs: 0 })).resolves.toEqual({
      result: "done",
      peakBytes: 600,
      keptBytes: 600,
    });
  });

  it("rejects as the work does", async () => {
    const failure = new Error("no import");

    await expect(
      growthWhile(() => Promise.reject(failure), {
        usage: async () => 0,
        everyMs: 0,
      }),
    ).rejects.toBe(failure);
  });
});
