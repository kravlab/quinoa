// The helpers beside the types of libav.js.
import { describe, expect, it } from "vitest";
import { timestampOf } from "./worker/conversion/libav.ts";

describe("timestampOf", () => {
  /** FFmpeg's AV_NOPTS_VALUE, and a stand-in that joins the halves of a number. */
  const libav = {
    AV_NOPTS_VALUE: -(2 ** 63),
    i64tof64: (low: number, high: number) => high * 2 ** 32 + low,
  };

  it("joins the halves, and gives null for a timestamp that is none", () => {
    expect(timestampOf(libav, 5, 1)).toBe(4294967301);
    expect(timestampOf(libav, 0, -(2 ** 31))).toBeNull();
  });
});
