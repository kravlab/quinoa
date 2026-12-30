// The inline failure of a video that stops working while it is open (PLAY-19,
// PLAY-24, ERR-4).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { settled } from "../../core/testing/app-harness.ts";
import { FakePickedFile } from "../../core/testing/fake-picked-file.ts";
import { button } from "../shared/testing/locators.ts";
import { renderDesktop, renderPlayer } from "./testing/render-desktop.ts";

const failure = page.getByRole("alert");
const TEXT =
  "Playback of “a.mp4” failed. The file may be damaged or no longer readable.";

/** The desktop UI with a video that broke 4 s in, while it played. */
async function renderFailed() {
  const harness = await renderPlayer(100_000);
  await harness.engine.play();
  harness.engine.advance(4_000);
  harness.engine.fail(new Error("decode"));
  return harness;
}

describe("a video that fails", () => {
  it("is said so over the picture, without a Notice", async () => {
    const harness = await renderFailed();

    await expect.element(failure.getByText(TEXT)).toBeVisible();
    expect(failure.elements()).toHaveLength(1);
    expect(harness.notices).toEqual([]);
  });

  it("wraps a very long file name inside its card", async () => {
    const harness = await renderDesktop();
    await harness.open(`${"episode".repeat(40)}.mp4`);

    harness.engine.fail(new Error("decode"));

    await expect.element(failure).toBeVisible();
    const card = failure.element();
    expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
  });
});

describe("Retry", () => {
  it("opens the file again where it broke, and the failure goes", async () => {
    const harness = await renderFailed();
    const broken = harness.engine;

    await button("Retry").click();

    await expect.element(failure).not.toBeInTheDocument();
    expect(harness.engine).not.toBe(broken);
    expect(harness.engine.file).toBe(broken.file);
    expect(read(harness.engine.playback)).toMatchObject({
      paused: true,
      timeMs: 4_000,
    });
  });

  it("leaves the failure when the file cannot be opened again", async () => {
    const harness = await renderFailed();
    harness.nextOpen({ reason: "unreadable" });

    await button("Retry").click();
    await settled();

    expect(harness.engines).toHaveLength(2);
    await expect.element(failure.getByText(TEXT)).toBeVisible();
    await expect.element(button("Retry")).toBeVisible();
  });
});

describe("Open file of the failure", () => {
  it("opens another video, which has no failure", async () => {
    const harness = await renderFailed();
    harness.fileAccess.nextPick([new FakePickedFile("b.mp4")]);

    await button("Open file").click();

    await expect.element(failure).not.toBeInTheDocument();
    expect(harness.engine.file?.name).toBe("b.mp4");
  });
});

describe("the panel under a failure", () => {
  it("keeps working, also its menu", async () => {
    const harness = await renderFailed();

    await button("Seek forward 5 s").click();
    await page.getByRole("button", { name: /Speed/ }).click();
    await page.getByRole("menuitemradio", { name: "1.5×" }).click();
    await button("Retry").click();

    await expect.element(failure).not.toBeInTheDocument();
    expect(read(harness.engine.playback).timeMs).toBe(9_000);
    expect(harness.engine.speed).toBe(1.5);
  });
});
