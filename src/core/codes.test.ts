import { describe, expect, it } from "vitest";
import { CODES, type CodeActionId } from "./codes.ts";

describe("CodeActionId", () => {
  // Checked by the type check: the UI has a button text for these only.
  it("names only the commands that Appendix A gives a code", () => {
    const actions: CodeActionId[] = [
      "app.install",
      "app.open-file",
      "app.reload",
      "app.download-decoder-and-open",
      "app.download-decoder",
      "play.retry",
      "sub.open-encoding",
      "sub.unload",
      "dict.pick-again",
      "dict.dismiss-failed",
      "pop.retry-lookup",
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

    expect(actions).toHaveLength(16);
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
      "open.needs-decoder": {
        level: "error",
        notice: "always",
        inline: "video-area",
        actions: ["app.download-decoder-and-open", "app.open-file"],
      },
      "app.unexpected-error": {
        level: "error",
        notice: "once-per-series",
        inline: "none",
        actions: ["app.reload"],
      },
      "app.decoder-not-downloaded": {
        level: "error",
        notice: "always",
        inline: "none",
        actions: ["app.download-decoder"],
      },
      "play.failed": {
        level: "error",
        notice: "never",
        inline: "video-area",
        actions: ["play.retry", "app.open-file"],
      },
      "play.audio-track-failed": {
        level: "error",
        notice: "always",
        inline: "none",
        actions: [],
      },
      "play.sound-needs-decoder": {
        level: "warning",
        notice: "always",
        inline: "none",
        actions: ["app.download-decoder"],
        staysUntilClosed: true,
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
      "dict.hunspell-unusable": {
        level: "warning",
        notice: "always",
        inline: "dictionary-row",
        actions: [],
      },
      "dict.not-readable": {
        level: "error",
        notice: "never",
        inline: "tab",
        actions: ["pop.retry-lookup"],
      },
      // With the action that DICT-31 asks for.
      "dict.damaged": {
        level: "error",
        notice: "never",
        inline: "dictionary-row",
        actions: ["dict.pick-again"],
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
        actions: ["app.install"],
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
      "build.new-version": {
        level: "warning",
        notice: "always",
        inline: "none",
        actions: ["app.reload"],
        staysUntilClosed: true,
      },
      "build.close-other-windows": {
        level: "warning",
        notice: "always",
        inline: "none",
        actions: [],
        staysUntilClosed: true,
      },
      "build.version": {
        level: "log-only",
        notice: "never",
        inline: "none",
        actions: [],
      },
    });
  });
});
