// How long the mobile UI shows a Notice (ERR-6).
import { tick } from "svelte";
import { beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { ignoredFiles, warnings } from "./testing/notices.ts";
import { pass, useFakeTime } from "../shared/testing/hiding-panel.ts";
import { renderPlayer, renderWithNotices } from "./testing/render-mobile.ts";
import { pan, release, tap, touch } from "./testing/touch.ts";

useFakeTime();
// Off every Notice, where an earlier test may have left the mouse.
beforeEach(() => userEvent.unhover(document.body));

describe("the time a Notice is shown", () => {
  it("is 6 s for a warning", async () => {
    const harness = await renderPlayer();
    await harness.open("a.mp4", "notes.txt");

    await pass(5_999);
    expect(ignoredFiles()).toEqual(["notes.txt"]);

    await pass(1);
    expect(ignoredFiles()).toEqual([]);
  });

  it("has no end for the update warnings (ERR-20)", async () => {
    const { notices } = await renderWithNotices();
    notices.add({ code: "build.new-version", params: { videoOpen: false } });
    notices.add({ code: "build.close-other-windows", params: {} });
    await tick();

    await pass(60 * 60_000);

    expect(warnings().map((each) => each.textContent.trim())).toEqual([
      "Close other Quinoa windows.",
      expect.stringContaining("New version available."),
    ]);
  });

  it("has no end for an error", async () => {
    const harness = await renderPlayer();
    await harness.open("a.mp4", "b.mp4");

    await pass(60 * 60_000);

    expect(page.getByRole("alert").elements()).toHaveLength(1);
  });

  it("stands still while newer Notices push a warning out", async () => {
    const harness = await renderPlayer();
    await harness.open("a.mp4", "notes.txt");
    await pass(4_000);
    for (const name of ["1.txt", "2.txt", "3.txt"]) {
      await harness.open("a.mp4", name);
    }
    expect(ignoredFiles()).toEqual(["3.txt", "2.txt", "1.txt"]);
    await pass(3_000);

    await tap(warnings()[0]!.querySelector("button")!);

    await pass(1_999);
    expect(ignoredFiles()).toEqual(["2.txt", "1.txt", "notes.txt"]);
    await pass(1);
    expect(ignoredFiles()).toEqual(["2.txt", "1.txt"]);
  });

  it("stands still while a finger is on a warning", async () => {
    const harness = await renderPlayer();
    await harness.open("a.mp4", "notes.txt");
    await pass(4_000);

    await touch(warnings()[0]!);
    await pass(60_000);
    expect(ignoredFiles()).toEqual(["notes.txt"]);

    await release();
    await pass(1_999);
    expect(ignoredFiles()).toEqual(["notes.txt"]);
    await pass(1);
    expect(ignoredFiles()).toEqual([]);
  });

  it("stands still also while that finger scrolls the stack", async () => {
    const harness = await renderPlayer();
    await harness.open("a.mp4", "notes.txt");

    await touch(warnings()[0]!);
    await pan();
    await pass(60_000);

    expect(ignoredFiles()).toEqual(["notes.txt"]);
    await release();
  });

  it("stands still until the last finger is lifted", async () => {
    const harness = await renderPlayer();
    await harness.open("a.mp4", "notes.txt");
    const warning = warnings()[0]!;
    await touch(warning, 1);
    await touch(warning.querySelector("button")!, 2);

    await release("touchend", 2);
    await pass(60_000);
    expect(ignoredFiles()).toEqual(["notes.txt"]);

    await release("touchend", 1);
    await pass(6_000);
    expect(ignoredFiles()).toEqual([]);
  });

  it("stands still while a mouse is over a warning", async () => {
    const harness = await renderPlayer();
    await harness.open("a.mp4", "notes.txt");
    await pass(4_000);

    await page.getByRole("status").hover();
    await pass(60_000);
    expect(ignoredFiles()).toEqual(["notes.txt"]);

    // Of the 2 s that are left. Moving the mouse may take fake time as well, so
    // this does not ask for the exact end.
    await userEvent.unhover(document.body);
    await pass(1_000);
    expect(ignoredFiles()).toEqual(["notes.txt"]);
    await pass(1_000);
    expect(ignoredFiles()).toEqual([]);
  });
});
