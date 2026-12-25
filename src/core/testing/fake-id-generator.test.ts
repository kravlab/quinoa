import { describe, expect, it } from "vitest";
import { describeIdGeneratorContract } from "../id-generator.contract.ts";
import { FakeIdGenerator } from "./fake-id-generator.ts";

describeIdGeneratorContract("FakeIdGenerator", () => new FakeIdGenerator());

describe("FakeIdGenerator", () => {
  it("counts up in the last group", () => {
    const generator = new FakeIdGenerator();

    expect([generator.newId(), generator.newId()]).toEqual([
      "00000000-0000-4000-8000-000000000001",
      "00000000-0000-4000-8000-000000000002",
    ]);
  });
});
