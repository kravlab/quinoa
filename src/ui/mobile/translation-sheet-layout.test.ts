// Where the Translation pop-up of the mobile UI lies, how large it is, and where
// the subtitles stand meanwhile (POP-18, POP-25).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { cuesOf } from "../shared/testing/cues.ts";
import { encodingList } from "../shared/testing/encoding.ts";
import { panelElement } from "../shared/testing/locators.ts";
import { measured, reachable } from "../shared/testing/looks.ts";
import { loadBroken } from "../shared/testing/track-marks.ts";
import {
  connected,
  longArticle,
  popUp,
  popUpBox,
  popUpWord,
  tab,
} from "../shared/testing/translation-pop-up.ts";
import { middleOf } from "../shared/testing/words.ts";
import {
  openArticle,
  renderLongArticle,
  renderWithCues,
} from "./testing/sheet.ts";
import { controls, SCREENS } from "./testing/targets.ts";

describe.each(SCREENS)("on a screen of %i by %i px", (width, height) => {
  it("lies at the bottom edge, as wide as the screen and half as high at most", async () => {
    await renderLongArticle({ screen: [width, height] });

    const box = popUpBox();
    expect([box.left, box.right, box.bottom]).toEqual([0, width, height]);
    expect(box.height).toBeLessThanOrEqual(height / 2);
  });

  it("has Track 1 above it or the panel, and Track 2 where it was", async () => {
    await renderWithCues({
      screen: [width, height],
      wiring: connected(longArticle()),
    });
    const topOfTrack2 = cuesOf(2).top();

    await openArticle();

    const panelTop = panelElement().getBoundingClientRect().top;
    expect(cuesOf(1).bottom()).toBeLessThanOrEqual(
      Math.min(popUpBox().top, panelTop),
    );
    expect(cuesOf(1).top()).toBeGreaterThanOrEqual(cuesOf(2).bottom());
    expect(cuesOf(2).top()).toBe(topOfTrack2);
  });
});

describe("a Notice over a low screen with the sheet", () => {
  it("keeps its buttons within reach, however many there are (ERR-8)", async () => {
    const harness = await renderLongArticle({ screen: [740, 360] });
    harness.app.reportUnexpectedError(new Error("bug"));
    await harness.open("a.mp4", "b.mp4");
    // Not Track 1, whose Word the sheet is for.
    await loadBroken(harness, 2, "sub.unparsable");
    await expect.poll(() => page.getByRole("alert").elements()).toHaveLength(3);
    await measured();

    const buttons = page
      .getByRole("alert")
      .elements()
      .flatMap((notice) => controls(notice));
    expect(buttons.length).toBeGreaterThanOrEqual(3);
    expect(popUp.elements()).toHaveLength(1);
    expect(buttons.filter((each) => !reachable(each))).toEqual([]);
  });
});

/**
 * The sheet for "panic" over two tracks of the largest text: `one` in Track 1
 * and two lines in Track 2.
 */
async function openOverHighTracks(
  width: number,
  height: number,
  one = "Don't panic\nand carry on",
) {
  const harness = await renderWithCues({
    screen: [width, height],
    texts: { one, two: "Keine Panik\nund weiter so" },
    wiring: connected(longArticle()),
  });
  for (const track of [1, 2] as const) {
    harness.app.commands.run({
      id: "sub.set-font-size",
      args: { track, percent: 10 },
    });
  }
  await measured();
  await openArticle();
  return harness;
}

describe.each([
  [360, 740],
  [844, 390],
] as const)(
  "tracks that meet above the sheet, %i by %i px",
  (width, height) => {
    it("leave the clicked Word of Track 1 on top, to be tapped (POP-18)", async () => {
      await openOverHighTracks(width, height);

      const { x, y } = middleOf("panic");

      const hit = document.elementFromPoint(x, y)!;
      expect(page.getByTestId("track-1").element().contains(hit)).toBe(true);
      expect(hit.textContent).toBe("panic");
    });
  },
);

describe("a Notice where Track 1 reaches up to it", () => {
  it("lies over Track 1, also while that lies over Track 2 (ERR-8)", async () => {
    // Three lines, the first of which reaches the top of this low screen.
    const harness = await openOverHighTracks(
      844,
      390,
      "Don't panic\nand carry\non",
    );
    harness.app.reportUnexpectedError(new Error("bug"));
    await expect.element(page.getByRole("alert")).toBeVisible();
    await measured();

    const { x, y } = middleOf("panic");

    const notice = page.getByRole("alert").element();
    expect(notice.contains(document.elementFromPoint(x, y))).toBe(true);
  });
});

describe("a menu of the panel that opens under the sheet", () => {
  it("is covered by it (POP-25)", async () => {
    const harness = await renderLongArticle();

    harness.app.commands.run({ id: "sub.open-encoding", args: { track: 1 } });
    await expect.element(encodingList(1)).toBeInTheDocument();

    expect(reachable(popUpWord.element())).toBe(true);
    expect(reachable(tab("English").element())).toBe(true);
  });
});
