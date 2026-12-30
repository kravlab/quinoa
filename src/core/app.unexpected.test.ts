// Failures nobody foresaw and the series they form (ERR-9, ERR-14, ERR-21),
// through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";

/** The Notice of ERR-14. */
const SOMETHING_WENT_WRONG = { code: "app.unexpected-error", params: {} };

/** Closes what is shown, as the user does with the button of a Notice. */
function closeNotices({ app }: AppHarness): void {
  for (const { id } of read(app.notices.visible)) app.notices.close(id);
}

describe("an unexpected error", () => {
  it("is reported with its cause when nothing in core caused it", () => {
    const harness = new AppHarness();
    const cause = new TypeError("a bug");

    harness.app.reportUnexpectedError(cause);

    expect(harness.notices).toEqual([SOMETHING_WENT_WRONG]);
    expect(harness.logger.entries).toEqual([
      { ...SOMETHING_WENT_WRONG, level: "error", cause },
    ]);
  });

  it("is reported when opening a video fails for no known reason", async () => {
    const harness = new AppHarness();
    await harness.open("current.mp4");
    const cause = new TypeError("a bug");
    harness.nextOpen({ rejectsWith: cause });

    await harness.open("next.mp4");

    expect(harness.notices).toEqual([SOMETHING_WENT_WRONG]);
    expect(harness.logger.entries).toEqual([
      { ...SOMETHING_WENT_WRONG, level: "error", cause },
    ]);
    expect(harness.engine.closed).toBe(true);
    expect(harness.playbackSession?.fileName).toBe("current.mp4");
  });

  it("offers a reload, which reloads the page", async () => {
    const harness = new AppHarness();

    harness.app.commands.run({ id: "app.reload" });
    // It asks the browser first whether a new version waits (BUILD-13).
    await settled();

    expect(harness.reloads).toBe(1);
  });

  // The next page starts anew, so there is nothing left for the user to do.
  it("is only logged in a page that is about to reload", () => {
    const harness = new AppHarness();
    const cause = new Error("late");
    harness.app.commands.run({ id: "app.reload" });

    harness.app.reportUnexpectedError(cause);

    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([
      { ...SOMETHING_WENT_WRONG, level: "error", cause },
    ]);
  });

  it("gives a Notice again after a command completed since (ERR-21)", () => {
    const harness = new AppHarness();
    harness.app.reportUnexpectedError(new Error("first"));
    closeNotices(harness);

    harness.app.commands.run({ id: "play.toggle" });
    harness.app.reportUnexpectedError(new Error("second"));

    expect(harness.notices).toEqual([SOMETHING_WENT_WRONG]);
  });

  it("gives no other Notice when only a command begun before it completes", async () => {
    const harness = new AppHarness();
    const choose = harness.fileAccess.nextPickPending();
    harness.app.commands.run({ id: "app.open-file" });
    harness.app.reportUnexpectedError(new Error("first"));
    closeNotices(harness);

    choose("cancelled");
    await settled();
    harness.app.reportUnexpectedError(new Error("second"));

    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toHaveLength(2);
  });

  // The command fails only when the refusal arrives, so it ends no series.
  it("gives one Notice for a browser that refuses to play again and again", async () => {
    const harness = new AppHarness();
    await harness.open("a.mp4");
    const cause = new Error("not allowed");
    harness.engine.refusePlay(cause);

    harness.app.commands.run({ id: "play.toggle" });
    await settled();
    expect(harness.notices).toEqual([SOMETHING_WENT_WRONG]);
    closeNotices(harness);
    harness.app.commands.run({ id: "play.toggle" });
    await settled();

    expect(harness.notices).toEqual([]);
    const failure = { ...SOMETHING_WENT_WRONG, level: "error", cause };
    expect(harness.logger.entries).toEqual([failure, failure]);
  });
});
