// The message catalog every UI string comes from (UI-7).
import { describe, expect, it } from "vitest";

import { t } from "./messages.ts";

describe("t", () => {
  it("returns the app name", () => {
    expect(t("app.name")).toBe("Quinoa");
  });

  it("returns the text of the Retry action of a code", () => {
    expect(t("command.play.retry")).toBe("Retry");
  });

  it("returns the text of the Retry action of a Tab (POP-13)", () => {
    expect(t("command.pop.retry-lookup")).toBe("Retry");
  });

  it("returns the title of the unsupported-browser page", () => {
    expect(t("unsupported.title")).toBe("Browser not supported");
  });

  it("says why the app does not start", () => {
    expect(t("unsupported.reason")).toBe(
      "This browser lacks features that Quinoa needs.",
    );
  });

  it("introduces the list of supported browsers", () => {
    expect(t("unsupported.browsers-lead")).toBe("Use one of these browsers:");
  });

  // Chromium on Linux desktop and on Android is what the MVP supports (ARCH-2).
  it("names Google Chrome as a supported browser", () => {
    expect(t("unsupported.chrome")).toBe(
      "Google Chrome on Linux desktop and Android",
    );
  });

  it("names Microsoft Edge as a supported browser", () => {
    expect(t("unsupported.edge")).toBe(
      "Microsoft Edge on Linux desktop and Android",
    );
  });

  it("puts the parameters into a text that has some", () => {
    expect(t("time.position", { time: "0:05", duration: "1:23" })).toBe(
      "0:05 of 1:23",
    );
  });

  // A file may be called anything, also like a parameter.
  it("leaves a parameter alone that looks like another one", () => {
    expect(t("time.position", { time: "{duration}", duration: "$&" })).toBe(
      "{duration} of $&",
    );
  });
});
