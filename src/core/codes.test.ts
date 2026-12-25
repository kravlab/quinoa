import { describe, expect, it } from "vitest";
import { actionsOf, CODES, type CodeActionId } from "./codes.ts";

describe("actionsOf", () => {
  it.each([1, 2] as const)(
    "runs the actions of a report about Track %s on that track",
    (track) => {
      const open = { id: "sub.open-encoding", args: { track } };
      const about = { track, file: "a.srt" };

      expect(actionsOf({ code: "sub.unparsable", params: about })).toEqual([
        open,
        { id: "sub.unload", args: { track } },
      ]);
      expect(actionsOf({ code: "sub.wrong-encoding", params: about })).toEqual([
        open,
      ]);
      expect(
        actionsOf({
          code: "sub.partly-skipped",
          params: { ...about, count: 1, firstLine: 1 },
        }),
      ).toEqual([open]);
    },
  );

  it("runs the actions of a failed import on its dictionary (DICT-8)", () => {
    const params = {
      dictionary: "a",
      name: "cs-en",
      reason: "damaged",
    } as const;

    expect(actionsOf({ code: "dict.import-failed", params })).toStrictEqual([
      { id: "dict.pick-again", args: { dictionary: "a" } },
      { id: "dict.dismiss-failed", args: { dictionary: "a" } },
    ]);
  });

  it("gives the commands of a report about no track no arguments", () => {
    expect(actionsOf({ code: "play.failed", params: {} })).toStrictEqual([
      { id: "play.retry" },
      { id: "app.open-file" },
    ]);
    expect(
      actionsOf({ code: "open.no-single-video", params: {} }),
    ).toStrictEqual([]);
  });
});

describe("CodeActionId", () => {
  // Checked by the type check: the UI has a button text for these only.
  it("names only the commands that Appendix A gives a code", () => {
    const actions: CodeActionId[] = [
      "app.open-file",
      "app.reload",
      "play.retry",
      "sub.open-encoding",
      "sub.unload",
      "dict.pick-again",
      "dict.dismiss-failed",
      // @ts-expect-error dict.cancel-import is no action of a code.
      "dict.cancel-import",
      // @ts-expect-error play.toggle-mute is no action of a code.
      "play.toggle-mute",
      // @ts-expect-error play.seek-to needs a position.
      "play.seek-to",
      // @ts-expect-error sub.toggle-visible is no action of a code.
      "sub.toggle-visible",
      // @ts-expect-error sub.set-encoding needs an encoding besides the track.
      "sub.set-encoding",
    ];

    expect(actions).toHaveLength(12);
  });
});

describe("CODES", () => {
  // Checked by the type check: `actionsOf` takes the track from the parameters.
  it("lets only a code about a track name an action of a track", () => {
    const aboutNoTrack: (typeof CODES)["play.failed"]["actions"] = [
      "play.retry",
      // @ts-expect-error play.failed has no track to unload.
      "sub.unload",
    ];
    const aboutATrack: (typeof CODES)["sub.unparsable"]["actions"] = [
      "sub.unload",
    ];

    expect([...aboutNoTrack, ...aboutATrack]).toHaveLength(3);
  });

  // The same for the dictionary.
  it("lets only a code about a dictionary name an action of a dictionary", () => {
    const aboutATrack: (typeof CODES)["sub.unparsable"]["actions"] = [
      // @ts-expect-error sub.unparsable has no dictionary to dismiss.
      "dict.dismiss-failed",
    ];
    const aboutADictionary: (typeof CODES)["dict.import-failed"]["actions"] = [
      "dict.dismiss-failed",
      // @ts-expect-error dict.import-failed has no track to unload.
      "sub.unload",
    ];

    expect([...aboutATrack, ...aboutADictionary]).toHaveLength(3);
  });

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
      "open.state-unavailable": {
        level: "warning",
        notice: "always",
        inline: "none",
        actions: [],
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
        inline: "track-row",
        actions: ["sub.open-encoding", "sub.unload"],
      },
      "sub.wrong-encoding": {
        level: "warning",
        notice: "always",
        inline: "track-row",
        actions: ["sub.open-encoding"],
      },
      "sub.partly-skipped": {
        level: "warning",
        notice: "always",
        inline: "track-row",
        actions: ["sub.open-encoding"],
      },
      "dict.not-enough-space": {
        level: "error",
        notice: "always",
        inline: "none",
        actions: [],
      },
      "dict.import-failed": {
        level: "error",
        notice: "always",
        inline: "dictionary-row",
        actions: ["dict.pick-again", "dict.dismiss-failed"],
      },
      "dict.unavailable": {
        level: "error",
        notice: "never",
        inline: "dictionary-settings-and-pop-up",
        actions: [],
      },
      // Its condition for a Notice is up to the one who reports it.
      "store.not-persisted": {
        level: "warning",
        notice: "always",
        inline: "dictionary-settings",
        actions: [],
      },
      "store.settings-not-saved": {
        level: "error",
        notice: "always",
        inline: "none",
        actions: [],
      },
      "store.state-not-saved": {
        level: "error",
        notice: "once-per-series",
        inline: "none",
        actions: [],
      },
    });
  });
});
