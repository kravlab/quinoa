// What the mobile UI shows over the picture of the open video: the subtitles, the
// feedback message and the playback failure (UI-1). How each behaves is tested
// with the desktop UI, which shares them.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { settled } from "../../core/testing/app-harness.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { bottomOfText } from "../shared/testing/cues.ts";
import { encodingItem, encodingList } from "../shared/testing/encoding.ts";
import { button, panelElement } from "../shared/testing/locators.ts";
import { reachable } from "../shared/testing/looks.ts";
import {
  rowButton,
  subtitlesButton,
} from "../shared/testing/subtitles-menu.ts";
import { clickText, showCues } from "../shared/testing/translation-pop-up.ts";
import { renderPlayer } from "./testing/render-mobile.ts";
import { onScreen } from "./testing/targets.ts";

/** Everything that the video is shown in. */
const area = () => page.getByTestId("video-area").element();

describe("the picture", () => {
  it("is in the video area, which fills the screen under the panel too", async () => {
    await page.viewport(360, 740);
    const { engine } = await renderPlayer();

    expect(area().contains(engine.container as HTMLElement)).toBe(true);
    expect(area().getBoundingClientRect()).toMatchObject({
      x: 0,
      y: 0,
      width: 360,
      height: 740,
    });
  });
});

describe("the subtitles", () => {
  it("of Track 1 stay above the panel (PLAY-11)", async () => {
    await page.viewport(844, 390);
    const harness = await renderPlayer(100_000);
    await showCues(harness);

    const panel = panelElement().getBoundingClientRect();
    expect(bottomOfText()).toBeLessThanOrEqual(panel.top);
  });

  it("take a tap on a Word as a click (POP-9)", async () => {
    await page.viewport(844, 390);
    const harness = await renderPlayer(100_000);
    await showCues(harness);

    await clickText("panic");

    const popUp = read(harness.playbackSession!.popUp);
    expect(popUp?.word.word.text).toBe("panic");
  });
});

describe("the feedback message", () => {
  it("is in the centre of the video area (SUB-42)", async () => {
    await page.viewport(360, 740);
    const harness = await renderPlayer();
    await harness.pickFile(1, srtFile("a.srt"));
    await subtitlesButton.click();
    await rowButton(1, "Increase subtitle offset").click();
    const message = page.getByTestId("feedback");
    await expect.element(message).toHaveTextContent("Track 1 offset +0.1 s");

    const { x, y, width, height } = message.element().getBoundingClientRect();

    expect(x + width / 2).toBeCloseTo(180, 0);
    expect(y + height / 2).toBeCloseTo(370, 0);
  });
});

describe("a video that fails", () => {
  it.each([
    [320, 568],
    [740, 360],
  ])(
    "says so above the panel of a %i by %i px screen, with its actions (PLAY-19)",
    async (width, height) => {
      await page.viewport(width, height);
      const harness = await renderPlayer(100_000);
      harness.engine.fail(new Error("decode"));
      const failure = page.getByRole("alert");
      await expect.element(failure).toBeVisible();
      expect(onScreen(failure.element())).toBe(true);
      expect(
        failure.element().getBoundingClientRect().bottom,
      ).toBeLessThanOrEqual(panelElement().getBoundingClientRect().top);
      expect(reachable(button("Open file").element())).toBe(true);

      await button("Retry").click();

      await expect.element(failure).not.toBeInTheDocument();
    },
  );
});

describe("a request for the Encoding item of a track", () => {
  it("opens the menu with its list (ERR-12)", async () => {
    const harness = await renderPlayer();
    await harness.pickFile(2, srtFile("a.srt", ""));
    await settled();

    harness.app.commands.run({ id: "sub.open-encoding", args: { track: 2 } });

    await expect.element(encodingList(2)).toBeVisible();
    await expect.element(encodingItem(2, "Auto (UTF-8)")).toHaveFocus();
  });
});
