import { describe, expect, it } from "vitest";
import { chooseUi } from "./ui-choice.ts";

describe("chooseUi", () => {
  it("picks the mobile UI for a coarse primary pointer", () => {
    expect(chooseUi(true)).toBe("mobile");
  });

  it("picks the desktop UI for any other primary pointer", () => {
    expect(chooseUi(false)).toBe("desktop");
  });
});
