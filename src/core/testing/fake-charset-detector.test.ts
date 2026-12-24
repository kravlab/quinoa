import { describe, expect, it } from "vitest";
import { describeCharsetDetectorContract } from "../charset-detector.contract.ts";
import { FakeCharsetDetector } from "./fake-charset-detector.ts";

describeCharsetDetectorContract(
  "FakeCharsetDetector",
  (labels) => new FakeCharsetDetector(labels),
);

describe("FakeCharsetDetector", () => {
  it("has no idea unless a test tells it", () => {
    expect(new FakeCharsetDetector().detect()).toEqual([]);
  });
});
