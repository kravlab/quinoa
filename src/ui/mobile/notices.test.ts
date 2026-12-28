// The stack of Notices of the mobile UI (ERR-5, ERR-6, ERR-8). What a swipe does
// to a Notice is in notice-swipe.test.ts.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { srtFile } from "../../core/testing/srt-file.ts";
import { cuesOf } from "../shared/testing/cues.ts";
import { panelElement } from "../shared/testing/locators.ts";
import { boxOf, reachable } from "../shared/testing/looks.ts";
import { subtitlesMenu } from "../shared/testing/subtitles-menu.ts";
import { loadBroken } from "../shared/testing/track-marks.ts";
import { showCues } from "../shared/testing/translation-pop-up.ts";
import { renderPlayer, renderWithNotices } from "./testing/render-mobile.ts";
import { controls } from "./testing/targets.ts";

const alert = page.getByRole("alert");
const status = page.getByRole("status");

const NEW_VERSION = "New version available.";
const NEW_VERSION_WITH_VIDEO =
  "New version available. After the reload you will have to pick the video again.";

/** What a finger scrolls sideways around `element` once that is too wide. */
function sidewaysScrollers(element: Element): Element[] {
  const { parentElement } = element;
  if (!parentElement) return [];
  const scrolls = getComputedStyle(parentElement).overflowX === "auto";
  return [
    ...(scrolls ? [parentElement] : []),
    ...sidewaysScrollers(parentElement),
  ];
}

describe("the stack of Notices", () => {
  it.each([
    [360, 740],
    [844, 390],
  ])(
    "takes the full width at the top of a %i by %i px screen (ERR-8)",
    async (width, height) => {
      await page.viewport(width, height);
      const harness = await renderPlayer();

      await harness.open("a.mp4", "b.mp4");

      await expect.element(alert).toBeVisible();
      const { left, right, top } = boxOf(alert.element());
      expect(left).toBeLessThanOrEqual(8);
      expect(right).toBeGreaterThanOrEqual(width - 8);
      expect(top).toBeLessThanOrEqual(8);
    },
  );
});

describe("a stack too high for the room above the panel", () => {
  it("scrolls up and down only, with every button in reach", async () => {
    await page.viewport(844, 390);
    const harness = await renderPlayer();
    await loadBroken(harness, 1, "sub.unparsable");
    await loadBroken(harness, 2, "sub.unparsable");
    await harness.open("a.mp4", "b.mp4");
    await expect.poll(() => alert.elements()).toHaveLength(3);

    const [newest, , oldest] = alert.elements();
    expect(newest!.textContent).toContain("Pick exactly one video.");
    expect(boxOf(oldest!).bottom).toBeGreaterThan(boxOf(panelElement()).top);
    const buttons = alert.elements().flatMap((each) => controls(each));
    expect(buttons).toHaveLength(7);
    expect(buttons.filter((each) => !reachable(each))).toEqual([]);
    // A Notice that follows a finger to the side must not widen it.
    expect(sidewaysScrollers(newest!)).toEqual([]);
  });
});

describe("Track 2 while a Notice is shown", () => {
  it.each([
    [360, 740],
    [844, 390],
  ])(
    "is below the stack on %i by %i px, and back up after it (ERR-8)",
    async (width, height) => {
      await page.viewport(width, height);
      const harness = await renderPlayer(100_000);
      await showCues(harness);
      const track2 = cuesOf(2);
      const top = track2.top();

      await harness.open("a.mp4", "b.mp4");
      await expect.element(alert).toBeVisible();
      const { bottom } = boxOf(alert.element());
      await expect.poll(track2.top).toBeGreaterThanOrEqual(bottom);

      await alert.getByRole("button", { name: "Close" }).click();
      await expect.element(alert).not.toBeInTheDocument();
      await expect.poll(track2.top).toBe(top);
    },
  );
});

describe("a Notice", () => {
  it("goes away with its action, which it runs", async () => {
    const harness = await renderPlayer();
    await harness.pickFile(1, srtFile("track-1.srt", ""));

    await alert.getByRole("button", { name: "Unload" }).click();

    await expect.element(alert).not.toBeInTheDocument();
    expect(harness.trackOrNull(1)).toBeNull();
  });

  it("goes away with its action also when its cause stays", async () => {
    const harness = await renderPlayer();
    await harness.pickFile(1, srtFile("track-1.srt", ""));

    await alert.getByRole("button", { name: "Change encoding" }).click();

    await expect.element(alert).not.toBeInTheDocument();
    await expect.element(subtitlesMenu).toBeVisible();
  });

  it("has its actions side by side where the screen has the width", async () => {
    await page.viewport(844, 390);
    const harness = await renderPlayer();

    await harness.pickFile(1, srtFile("track-1.srt", ""));

    await expect.element(alert).toBeVisible();
    const [one, other] = ["Change encoding", "Unload"].map((name) =>
      boxOf(alert.getByRole("button", { name }).element()),
    );
    expect(one!.top).toBe(other!.top);
  });
});

describe("the Notice of a new version", () => {
  it.each([
    [false, NEW_VERSION],
    [true, NEW_VERSION_WITH_VIDEO],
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
      .element(status.getByText(NEW_VERSION_WITH_VIDEO))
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
