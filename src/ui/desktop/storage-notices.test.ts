// What the user is told when something cannot be saved, or when what was saved
// cannot be used (OPEN-12, STORE-15, STORE-16, ERR-6, ERR-16).
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";

import { StorageFullError } from "../../core/app-storage.ts";
import { settled } from "../../core/testing/app-harness.ts";
import { FakeAppStorage } from "../../core/testing/fake-app-storage.ts";
import { button } from "./testing/locators.ts";
import { renderDesktop, renderPlayer } from "./testing/render-desktop.ts";

const alert = page.getByRole("alert");
const status = page.getByRole("status");

/** The names of the buttons of a Notice: its actions and the closing one. */
const buttonsOf = (notice: Locator) =>
  notice
    .getByRole("button")
    .elements()
    .map((each) => each.getAttribute("aria-label") ?? each.textContent.trim());

/** Lets `ms` of the fake time go by and the UI follow. */
async function pass(ms: number): Promise<void> {
  vi.advanceTimersByTime(ms);
  await tick();
}

beforeEach(async () => {
  // Off every Notice, where an earlier test may have left the pointer.
  await userEvent.unhover(document.body);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("a video whose saved state cannot be used (OPEN-12)", () => {
  it("is told by a warning without actions, which goes after 6 s", async () => {
    const harness = await renderDesktop();
    harness.hasher.failWith(new Error("broken"));
    await harness.open("a.mp4");

    // Without `expect.element`, which moves the fake time on while it waits.
    await pass(5_999);
    expect(status.elements().map((each) => each.textContent.trim())).toEqual([
      "The saved state of this video could not be used. Its position and subtitles are not restored and will not be saved.",
    ]);
    expect(buttonsOf(status)).toEqual(["Close"]);
    expect(alert.elements()).toEqual([]);

    await pass(1);
    expect(status.elements()).toEqual([]);
  });
});

describe("storage that does not open (STORE-16)", () => {
  it("is told by an error without actions, which stays", async () => {
    const storage = new FakeAppStorage();
    storage.failOpen(new Error("broken"));
    await renderDesktop({ storage });
    await settled();

    await pass(60 * 60_000);

    await expect
      .element(alert.getByText("Settings and progress will not be saved."))
      .toBeVisible();
    expect(buttonsOf(alert)).toEqual(["Close"]);
  });
});

describe("a write that fails (STORE-15)", () => {
  it.each([
    {
      reason: "the storage is full",
      cause: new StorageFullError(),
      text: "The latest change was not saved: storage full. Free up some disk space.",
    },
    {
      reason: "it fails otherwise",
      cause: new Error("broken"),
      text: "The latest change was not saved.",
    },
  ])(
    "is told by an error without actions, which stays, when $reason",
    async ({ cause, text }) => {
      const harness = await renderPlayer();
      harness.storage.failWrites(cause);

      await button("Mute").click();
      await settled();
      await pass(60 * 60_000);

      await expect
        .element(alert.getByText(text, { exact: true }))
        .toBeVisible();
      expect(buttonsOf(alert)).toEqual(["Close"]);
    },
  );
});
