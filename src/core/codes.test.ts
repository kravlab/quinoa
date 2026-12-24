import { describe, expect, it } from "vitest";
import { CODES, type CodeActionId } from "./codes.ts";

describe("CodeActionId", () => {
  // Checked by the type check: the UI has a button text for these only.
  it("names only the commands that Appendix A gives a code", () => {
    const actions: CodeActionId[] = [
      "app.open-file",
      "app.reload",
      "play.retry",
      // @ts-expect-error play.toggle-mute is no action of a code.
      "play.toggle-mute",
      // @ts-expect-error play.seek-to needs a position.
      "play.seek-to",
    ];

    expect(actions).toHaveLength(5);
  });
});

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
      "play.failed": {
        level: "error",
        notice: "never",
        inline: "video-area",
        actions: ["play.retry", "app.open-file"],
      },
      // The actions and the mark on the track's row that Appendix A gives the
      // last two come with the Subtitles menu.
      "sub.file-not-readable": {
        level: "error",
        notice: "always",
        inline: "none",
        actions: [],
      },
      "sub.format-not-recognized": {
        level: "error",
        notice: "always",
        inline: "none",
        actions: [],
      },
      "sub.too-large": {
        level: "error",
        notice: "always",
        inline: "none",
        actions: [],
      },
      "sub.unparsable": {
        level: "error",
        notice: "always",
        inline: "none",
        actions: [],
      },
      "sub.partly-skipped": {
        level: "warning",
        notice: "always",
        inline: "none",
        actions: [],
      },
    });
  });
});
