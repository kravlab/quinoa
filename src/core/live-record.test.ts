import { describe, expect, it } from "vitest";
import { liveRecord } from "./live-record.ts";
import { FakeClock } from "./testing/fake-clock.ts";

describe("a live record", () => {
  it("holds its content with what every record carries (STORE-1, STORE-5)", () => {
    const clock = new FakeClock();
    clock.advance(5000);

    const record = liveRecord(clock, {
      id: "id-1",
      key: "a key",
      content: "what is kept",
    });

    expect(record).toEqual({
      id: "id-1",
      key: "a key",
      schemaVersion: 1,
      modifiedAt: 1_893_456_005_000,
      deleted: false,
      content: "what is kept",
    });
  });
});
