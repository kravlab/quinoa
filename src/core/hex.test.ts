import { describe, expect, it } from "vitest";
import { hex } from "./hex.ts";

describe("hex", () => {
  it("writes each byte as two lower-case digits, in order", () => {
    expect(hex(Uint8Array.of(0, 10, 127, 255))).toBe("000a7fff");
  });

  it("gives an empty text for no bytes", () => {
    expect(hex(new Uint8Array())).toBe("");
  });
});
