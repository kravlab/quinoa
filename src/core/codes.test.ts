import { describe, expect, it } from "vitest";
import { CODES } from "./codes.ts";

describe("CODES", () => {
  // Compared with a literal copied from Appendix A, whose "yes" is "always".
  it("gives every code the level, surfaces and actions of Appendix A", () => {
    expect(CODES).toEqual({
      "open.no-single-video": {
        level: "error",
        notice: "always",
        inline: "none",
        actions: [],
      },
      "open.files-ignored": {
        level: "warning",
        notice: "always",
        inline: "none",
        actions: [],
      },
      "open.video-cannot-open": {
        level: "error",
        notice: "always",
        inline: "video-area",
        actions: ["app.open-file"],
      },
      "app.unexpected-error": {
        level: "error",
        notice: "once-per-series",
        inline: "none",
        actions: ["app.reload"],
      },
    });
  });
});
