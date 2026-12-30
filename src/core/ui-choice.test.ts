import { describe, expect, it } from "vitest";
import { chooseUi, UI_CHOICES } from "./ui-choice.ts";

describe("chooseUi", () => {
  it("picks the mobile UI for a coarse primary pointer", () => {
    expect(chooseUi("auto", true)).toBe("mobile");
  });

  it("picks the desktop UI for any other primary pointer", () => {
    expect(chooseUi("auto", false)).toBe("desktop");
  });

  it.each([true, false])(
    "picks the UI that the user has chosen, coarse pointer: %s (UI-2)",
    (coarse) => {
      expect(chooseUi("desktop", coarse)).toBe("desktop");
      expect(chooseUi("mobile", coarse)).toBe("mobile");
    },
  );
});

describe("UI_CHOICES", () => {
  it("offers Auto, Desktop and Mobile, in this order (UI-3)", () => {
    expect(UI_CHOICES).toEqual(["auto", "desktop", "mobile"]);
  });
});
