import { describe, expect, it } from "vitest";
import { actionsOf } from "./code-actions.ts";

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

  it("runs Retry of a Tab on the dictionary of that Tab (POP-13)", () => {
    const params = { dictionary: "a" };

    expect(actionsOf({ code: "dict.not-readable", params })).toStrictEqual([
      { id: "pop.retry-lookup", args: { dictionary: "a" } },
    ]);
  });

  it("gives the commands of a report about no track no arguments", () => {
    expect(
      actionsOf({ code: "play.failed", params: { file: "Episode 1.mp4" } }),
    ).toStrictEqual([{ id: "play.retry" }, { id: "app.open-file" }]);
    expect(
      actionsOf({ code: "open.no-single-video", params: {} }),
    ).toStrictEqual([]);
  });

  // Whether it can do anything now is for `Commands.available` to say.
  it("gives every action of the code, also the one to install the app (BUILD-19)", () => {
    const report = { code: "store.not-persisted", params: {} } as const;

    expect(actionsOf(report)).toStrictEqual([{ id: "app.install" }]);
  });
});
