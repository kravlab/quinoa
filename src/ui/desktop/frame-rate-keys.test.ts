// The keys and the focus of the frame rate lists of the desktop UI (PLAY-27).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { encodingButton, encodingList } from "../shared/testing/encoding.ts";
import {
  frameRateButton,
  frameRateList,
  frameRateOption,
  frameRateText,
  SIDES,
} from "../shared/testing/frame-rate.ts";
import { subtitlesMenu } from "../shared/testing/subtitles-menu.ts";
import { renderMenuWithTracks } from "./testing/render-menu.ts";

describe("the keys of an open frame rate list", () => {
  it.each(SIDES)(
    "move through the %s list with Up and Down, not the volume, and choose with Enter",
    async (side) => {
      const harness = await renderMenuWithTracks();
      harness.app.commands.run({
        id: "play.set-volume",
        args: { volume: 0.5 },
      });
      await frameRateButton(1, side).click();
      /** The assertions about the item with this name in the open list. */
      const option = (name: string) =>
        expect.element(frameRateOption(1, side, name));
      await option("Not set").toHaveFocus();

      await userEvent.keyboard("[ArrowUp]");
      await option("Not set").toHaveFocus();
      await userEvent.keyboard("[ArrowDown>3/]");
      await option("25").toHaveFocus();
      await userEvent.keyboard("[ArrowDown>12/]");
      await option("60").toHaveFocus();
      await userEvent.keyboard("[ArrowUp]");
      await option("59.94").toHaveFocus();

      await userEvent.keyboard("[Enter]");

      expect(harness.engine.volume).toBe(0.5);
      expect(read(harness.track(1).frameRates)[side]).toBe("59.94");
      await expect.element(frameRateList(1, side)).not.toBeInTheDocument();
      await expect.element(frameRateButton(1, side)).toHaveFocus();
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );

  it.each(SIDES)(
    "close only the %s list with Esc, and then the menu",
    async (side) => {
      const harness = await renderMenuWithTracks();
      await frameRateButton(2, side).click();
      await userEvent.keyboard("[ArrowDown]");

      await userEvent.keyboard("[Escape]");

      await expect.element(frameRateList(2, side)).not.toBeInTheDocument();
      await expect.element(frameRateButton(2, side)).toHaveFocus();
      await expect
        .element(frameRateButton(2, side))
        .toHaveTextContent(frameRateText(side, "Not set"));
      expect(read(harness.track(2).frameRates)[side]).toBeNull();
      await expect.element(subtitlesMenu).toBeVisible();

      await userEvent.keyboard("[Escape]");

      await expect.element(subtitlesMenu).not.toBeInTheDocument();
    },
  );

  it("close only the list, also when Esc is held", async () => {
    await renderMenuWithTracks();
    await frameRateButton(2, "source").click();

    await userEvent.keyboard("[Escape>3/]");

    await expect.element(frameRateList(2, "source")).not.toBeInTheDocument();
    await expect.element(subtitlesMenu).toBeVisible();
    await expect.element(frameRateButton(2, "source")).toHaveFocus();
  });
});

describe("one list at a time", () => {
  it("is open, among the lists of both tracks", async () => {
    await renderMenuWithTracks();
    await frameRateButton(1, "source").click();
    /** How many lists are open in the menu. */
    const open = () => subtitlesMenu.getByRole("menu").elements().length;

    await frameRateButton(1, "target").click();

    await expect.element(frameRateList(1, "target")).toBeVisible();
    await expect.element(frameRateList(1, "source")).not.toBeInTheDocument();

    await frameRateButton(2, "source").click();

    await expect.element(frameRateList(2, "source")).toBeVisible();
    expect(open()).toBe(1);

    await encodingButton(2).click();

    await expect.element(encodingList(2)).toBeVisible();
    expect(open()).toBe(1);
  });
});
