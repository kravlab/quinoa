// What the system Back action closes in the control panel (UI-12), on the
// CloseWatcher of the browser.
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import { encodingButton, encodingItem } from "../shared/testing/encoding.ts";
import { frameRateButton } from "../shared/testing/frame-rate.ts";
import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { button } from "../shared/testing/locators.ts";
import {
  subtitlesButton,
  subtitlesMenu,
} from "../shared/testing/subtitles-menu.ts";
import { systemBack, watchBelow } from "./testing/back.ts";
import {
  renderPlayer,
  renderPlayerWithTracks,
} from "./testing/render-mobile.ts";

/** The open lists of radio items. */
const lists = () => page.getByRole("menu").elements();

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a browser without CloseWatcher", () => {
  it("still opens the menus and closes them in the other ways (UI-12)", async () => {
    vi.stubGlobal("CloseWatcher", undefined);
    await renderPlayerWithTracks();

    await button("Speed: 1×").click();
    expect(lists()).toHaveLength(1);
    await userEvent.keyboard("{Escape}");
    await expect.poll(lists).toHaveLength(0);

    await subtitlesButton.click();
    await encodingButton(1).click();
    expect(lists()).toHaveLength(1);
    await userEvent.keyboard("{Escape}");
    await expect.poll(lists).toHaveLength(0);
    await subtitlesButton.click();
    await expect.poll(() => subtitlesMenu.elements()).toHaveLength(0);
  });
});

describe("Back with the Speed menu open", () => {
  it("closes it, with the focus on its button (UI-12)", async () => {
    await renderPlayer();
    await button("Speed: 1×").click();
    expect(lists()).toHaveLength(1);

    await systemBack();

    await expect.poll(lists).toHaveLength(0);
    await expect.element(button("Speed: 1×")).toHaveFocus();
  });
});

describe("Back with the Subtitles menu open", () => {
  it("closes it, with the focus on its button (UI-12)", async () => {
    await renderPlayerWithTracks();
    await subtitlesButton.click();
    expect(subtitlesMenu.elements()).toHaveLength(1);

    await systemBack();

    await expect.poll(() => subtitlesMenu.elements()).toHaveLength(0);
    await expect.element(subtitlesButton).toHaveFocus();
  });

  it.each([
    ["Encoding", () => encodingButton(1)],
    ["frame rate", () => frameRateButton(1, "source")],
  ])(
    "closes an open %s list first, then the menu (UI-12)",
    async (_list, listButton) => {
      await renderPlayerWithTracks();
      await subtitlesButton.click();
      await listButton().click();
      expect(lists()).toHaveLength(1);

      await systemBack();

      await expect.poll(lists).toHaveLength(0);
      await expect.element(listButton()).toHaveFocus();
      expect(subtitlesMenu.elements()).toHaveLength(1);

      await systemBack();

      await expect.poll(() => subtitlesMenu.elements()).toHaveLength(0);
      await expect.element(subtitlesButton).toHaveFocus();
    },
  );
});

describe("a list and its menu that open at once", () => {
  it("close one by one, the list first (UI-12)", async () => {
    const harness = await renderPlayerWithTracks();
    // The click that asks for the list in the app: two that open without one
    // close with one Back.
    await tapVideo();
    harness.app.commands.run({ id: "sub.open-encoding", args: { track: 1 } });
    await expect.poll(lists).toHaveLength(1);

    await systemBack();

    await expect.poll(lists).toHaveLength(0);
    expect(subtitlesMenu.elements()).toHaveLength(1);
  });
});

describe("Esc of a keyboard with a list open", () => {
  it("is taken once: it closes the list, not the menu too", async () => {
    await renderPlayerWithTracks();
    await openEncodingList();

    await userEvent.keyboard("{Escape}");

    await expect.poll(lists).toHaveLength(0);
    expect(subtitlesMenu.elements()).toHaveLength(1);
  });
});

/** The button of the Speed menu at the speed that a video opens with. */
const speedButton = () => button("Speed: 1×");

/** A tap beside every control: on the video, at its top left. */
const tapVideo = () =>
  userEvent.click(page.getByTestId("video-area"), {
    position: { x: 5, y: 5 },
  });

/** Opens the Encoding list of Track 1 in the Subtitles menu. */
async function openEncodingList(): Promise<void> {
  await subtitlesButton.click();
  await encodingButton(1).click();
}

describe("Back after a menu was closed in another way", () => {
  it.each([
    [
      "the Speed menu by a choice",
      async () => {
        await speedButton().click();
        await page.getByRole("menuitemradio", { name: "1.5×" }).click();
      },
    ],
    [
      "the Speed menu by its button",
      async () => {
        await speedButton().click();
        await speedButton().click();
      },
    ],
    [
      "the Speed menu by Esc",
      async () => {
        await speedButton().click();
        await userEvent.keyboard("{Escape}");
      },
    ],
    [
      "the Speed menu by a tap elsewhere",
      async () => {
        await speedButton().click();
        await tapVideo();
      },
    ],
    [
      "the Subtitles menu by its button",
      async () => {
        await subtitlesButton.click();
        await subtitlesButton.click();
      },
    ],
    [
      "the Subtitles menu by Esc",
      async () => {
        await subtitlesButton.click();
        await userEvent.keyboard("{Escape}");
      },
    ],
    [
      "the Subtitles menu, with a list, by a tap elsewhere",
      async () => {
        await openEncodingList();
        await tapVideo();
      },
    ],
    [
      "a list by a choice, then its menu",
      async () => {
        await openEncodingList();
        await encodingItem(1, "UTF-8").click();
        await subtitlesButton.click();
      },
    ],
    [
      "a list by its button, then its menu",
      async () => {
        await openEncodingList();
        await encodingButton(1).click();
        await subtitlesButton.click();
      },
    ],
    [
      "a list by Esc, then its menu by Esc",
      async () => {
        await openEncodingList();
        await userEvent.keyboard("{Escape}");
        await userEvent.keyboard("{Escape}");
      },
    ],
  ])("goes on past %s (UI-12)", async (_how, openAndClose) => {
    await renderPlayerWithTracks();
    const reachedBelow = watchBelow();

    await openAndClose();
    await expect.poll(lists).toHaveLength(0);
    expect(subtitlesMenu.elements()).toHaveLength(0);
    await systemBack();

    await expect.poll(reachedBelow).toBe(true);
  });
});

describe("Back after the panel went away with its menu", () => {
  useFakeTime();

  it.each([
    ["the Speed menu", () => speedButton().click()],
    ["the Subtitles menu and its list", openEncodingList],
  ])("goes on past %s (UI-12, PLAY-28)", async (_menu, open) => {
    const harness = await renderPlayerWithTracks({ durationMs: 100_000 });
    await harness.engine.play();
    await tick();
    const reachedBelow = watchBelow();
    await open();

    await pass(3_000);
    expect(panelShown()).toBe(false);
    await systemBack();

    await expect.poll(reachedBelow).toBe(true);
  });
});

describe("Back that closes something while the video plays", () => {
  useFakeTime();

  it.each([
    ["the Speed menu", () => speedButton().click()],
    ["the Subtitles menu", () => subtitlesButton.click()],
    ["a list in the Subtitles menu", openEncodingList],
  ])(
    "is input: the panel has its full time after %s (PLAY-10)",
    async (_closed, open) => {
      const harness = await renderPlayerWithTracks({ durationMs: 100_000 });
      await harness.engine.play();
      await tick();
      await open();
      await pass(2_500);

      await systemBack();
      await tick();

      await pass(2_900);
      expect(panelShown()).toBe(true);
      await pass(100);
      expect(panelShown()).toBe(false);
    },
  );
});
