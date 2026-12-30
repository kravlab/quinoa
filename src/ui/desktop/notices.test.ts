// The stack of Notices of the desktop UI (ERR-5, ERR-6, ERR-8).
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import { pass } from "../shared/testing/hiding-panel.ts";
import { renderDesktop, renderWithNotices } from "./testing/render-desktop.ts";

const alert = page.getByRole("alert");
const status = page.getByRole("status");

describe("a Notice", () => {
  it("tells an error at once", async () => {
    const harness = await renderDesktop();

    await harness.open("a.mp4", "b.mp4");

    await expect
      .element(
        alert.getByText(
          "The picked files contain no video or more than one. Pick exactly one video.",
        ),
      )
      .toBeVisible();
  });

  it("tells a warning without interrupting", async () => {
    const harness = await renderDesktop();

    await harness.open("a.mp4", "notes.txt");

    await expect
      .element(status.getByText("This picked file was ignored: notes.txt"))
      .toBeVisible();
  });

  it("goes away with its close button", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4", "b.mp4");

    await alert.getByRole("button", { name: "Close" }).click();

    await expect.element(alert).not.toBeInTheDocument();
    expect(harness.notices).toEqual([]);
  });

  it("offers to open another file for a video that cannot be opened", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4");
    harness.nextOpen({ reason: "unreadable" });
    await harness.open("b.mp4");
    harness.fileAccess.nextPick("cancelled");

    await alert.getByRole("button", { name: "Open file" }).click();

    expect(harness.fileAccess.dialogsShown).toBe(3);
    await expect.element(alert).not.toBeInTheDocument();
  });

  it("offers to reload after an unexpected error", async () => {
    const harness = await renderDesktop();
    harness.app.reportUnexpectedError(new Error("bug"));
    await expect
      .element(alert.getByText("Something went wrong."))
      .toBeVisible();

    await alert.getByRole("button", { name: "Reload" }).click();

    expect(harness.reloads).toBe(1);
    await expect.element(alert).not.toBeInTheDocument();
  });
});

describe("the Notice of a new version", () => {
  it.each([
    [false, "New version available."],
    [
      true,
      "New version available. After the reload you will have to pick the video again.",
    ],
  ])("says with videoOpen %s: %s (BUILD-12)", async (videoOpen, text) => {
    const { notices } = await renderWithNotices();

    notices.add({ code: "build.new-version", params: { videoOpen } });

    await expect.element(status.getByText(text)).toBeVisible();
  });

  it("follows a video that is opened while it is shown (BUILD-12)", async () => {
    const { notices } = await renderWithNotices();
    notices.add({ code: "build.new-version", params: { videoOpen: false } });
    await expect.element(status).toBeVisible();

    notices.update("build.new-version", { videoOpen: true });

    await expect
      .element(
        status.getByText(
          "New version available. After the reload you will have to pick the video again.",
        ),
      )
      .toBeVisible();
    expect(status.elements()).toHaveLength(1);
  });

  it("reloads with its button, which closes it (BUILD-13)", async () => {
    const { harness, notices } = await renderWithNotices();
    notices.add({ code: "build.new-version", params: { videoOpen: false } });

    await status.getByRole("button", { name: "Reload" }).click();

    expect(harness.reloads).toBe(1);
    await expect.element(status).not.toBeInTheDocument();
  });
});

describe("the stack of Notices", () => {
  it("shows the newest three, the newest on top (ERR-5)", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4", "b.mp4");
    await harness.open("a.mp4", "1.txt");
    await harness.open("a.mp4", "2.txt");

    await harness.open("a.mp4", "3.txt");

    await expect
      .element(status.getByText("This picked file was ignored: 3.txt"))
      .toBeVisible();
    const tops = ["3.txt", "2.txt", "1.txt"].map(
      (name) =>
        status
          .getByText(`This picked file was ignored: ${name}`)
          .element()
          .getBoundingClientRect().top,
    );
    expect(tops).toEqual(tops.toSorted((a, b) => a - b));
    expect(alert.elements()).toEqual([]);
  });

  it("is in the top right corner of the video area (ERR-8)", async () => {
    await page.viewport(1000, 600);
    const harness = await renderDesktop();
    await harness.open("a.mp4", "notes.txt");
    await expect.element(status).toBeVisible();

    const notice = status.element().getBoundingClientRect();
    const slider = page
      .getByRole("slider", { name: "Playback position" })
      .element()
      .getBoundingClientRect();

    expect(notice.top).toBeLessThan(30);
    expect(notice.left).toBeGreaterThan(500);
    expect(notice.right).toBeGreaterThan(970);
    expect(slider.top).toBeGreaterThan(500);
  });
});

describe("the time a Notice is shown", () => {
  beforeEach(async () => {
    // Off every Notice, where an earlier test may have left the pointer.
    await userEvent.unhover(document.body);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * The files the warnings on the screen name, from the top. These tests do not
   * wait with `expect.element`: it moves the fake time on while it waits.
   */
  const ignoredFiles = () =>
    status
      .elements()
      .map((notice) => notice.textContent.split(": ")[1]?.trim());

  it("is 6 s for a warning", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4", "notes.txt");

    await pass(5_999);
    expect(ignoredFiles()).toEqual(["notes.txt"]);

    await pass(1);
    expect(ignoredFiles()).toEqual([]);
  });

  it("does not begin again when another Notice comes", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4", "notes.txt");
    await pass(4_000);
    await harness.open("b.mp4", "cover.jpg");
    expect(ignoredFiles()).toEqual(["cover.jpg", "notes.txt"]);

    await pass(2_000);
    expect(ignoredFiles()).toEqual(["cover.jpg"]);

    await pass(4_000);
    expect(ignoredFiles()).toEqual([]);
  });

  it("has no end for the update warnings (ERR-20)", async () => {
    const { notices } = await renderWithNotices();
    notices.add({ code: "build.new-version", params: { videoOpen: false } });
    notices.add({ code: "build.close-other-windows", params: {} });
    await tick();

    await pass(60 * 60_000);

    expect(status.elements().map((each) => each.textContent.trim())).toEqual([
      "Close other Quinoa windows.",
      expect.stringContaining("New version available."),
    ]);
  });

  it("has no end for an error", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4", "b.mp4");

    await pass(60 * 60_000);

    expect(alert.elements()).toHaveLength(1);
  });

  it("stands still while the pointer is over a warning", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4", "notes.txt");
    await pass(4_000);

    await status.hover();
    await pass(60_000);
    expect(ignoredFiles()).toEqual(["notes.txt"]);

    // Of the 2 s that are left. Moving the pointer may take fake time as well,
    // so this does not ask for the exact end.
    await userEvent.unhover(document.body);
    await pass(1_000);
    expect(ignoredFiles()).toEqual(["notes.txt"]);

    await pass(1_000);
    expect(ignoredFiles()).toEqual([]);
  });

  it("stands still while newer Notices push a warning out", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4", "notes.txt");
    await pass(4_000);
    for (const name of ["1.txt", "2.txt", "3.txt"]) {
      await harness.open("a.mp4", name);
    }
    expect(ignoredFiles()).toEqual(["3.txt", "2.txt", "1.txt"]);
    await pass(3_000);

    // Its button, which the fake time does not have to wait for.
    status.elements()[0]?.querySelector("button")?.click();
    await tick();

    await pass(1_999);
    expect(ignoredFiles()).toEqual(["2.txt", "1.txt", "notes.txt"]);
    await pass(1);
    expect(ignoredFiles()).toEqual(["2.txt", "1.txt"]);
  });
});
