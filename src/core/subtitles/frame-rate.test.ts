// The frame rates that Frame rate correction is picked from (SUB-28).
import { describe, expect, it } from "vitest";
import { FRAME_RATES, framesPerSecond } from "./frame-rate.ts";

describe("framesPerSecond", () => {
  it("gives each frame rate of the lists its exact value (SUB-28)", () => {
    expect(FRAME_RATES.map((fps) => [fps, framesPerSecond(fps)])).toEqual([
      ["23.976", 24_000 / 1001],
      ["24", 24],
      ["25", 25],
      ["29.97", 30_000 / 1001],
      ["30", 30],
      ["50", 50],
      ["59.94", 60_000 / 1001],
      ["60", 60],
    ]);
  });
});
