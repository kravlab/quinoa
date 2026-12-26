// The clickable Words of Quinoa's subtitle layer: what a click on one does and
// which Word is highlighted (POP-6, POP-7, POP-15, SUB-41).
import { describe, expect, it } from "vitest";
import { cdp, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { AppHarness } from "../../core/testing/app-harness.ts";
import { at, layer, middleOf, park, renderLayer } from "./testing/words.ts";

/** Clicks the middle of that occurrence of `text`, as `middleOf` finds it. */
const click = (...where: Parameters<typeof middleOf>) =>
  userEvent.click(layer(), at(middleOf(...where)));

/** Whether the layer takes the pointer in the middle of `text` on Track 1. */
function takesPointer(text: string): boolean {
  const { x, y } = middleOf(text);
  return layer().contains(document.elementFromPoint(x, y));
}

/** The Word that core's Translation pop-up is open for. */
const openedWord = (harness: AppHarness) =>
  read(harness.playbackSession!.popUp)?.word;

/** What has a background in the layer, which only a highlighted Word has. */
const highlighted = () =>
  [...layer().querySelectorAll("*")].filter(
    (element) =>
      getComputedStyle(element).backgroundColor !== "rgba(0, 0, 0, 0)",
  );

/** The texts behind which a highlight lies. */
const highlights = () => highlighted().map((element) => element.textContent);

/** Whether the one highlight of the layer lies behind this occurrence. */
function isAloneHighlighted(...where: Parameters<typeof middleOf>): boolean {
  const { x, y } = middleOf(...where);
  const [first, ...more] = highlighted();
  const hit = document.elementFromPoint(x, y);
  return more.length === 0 && (first?.contains(hit) ?? false);
}

describe("a click on a Word", () => {
  it("opens the Translation pop-up for exactly that Word (POP-7)", async () => {
    const harness = await renderLayer(["Don't panic"]);

    await click("panic");

    const [cue] = read(harness.track(1).activeCues);
    expect(openedWord(harness)).toEqual({
      track: 1,
      cue,
      word: { text: "panic", start: 6 },
    });
    expect(openedWord(harness)!.cue).toBe(cue);
  });

  it("does so on Track 2 as well, also for the second of two equal Words (POP-6)", async () => {
    const harness = await renderLayer(["Hello"], ["no, no"]);

    await click("no", 2, 1);

    const [cue] = read(harness.track(2).activeCues);
    expect(openedWord(harness)).toEqual({
      track: 2,
      cue,
      word: { text: "no", start: 4 },
    });
    expect(openedWord(harness)!.cue).toBe(cue);
  });

  it("takes the pointer on Words only: not on punctuation, spaces or digits (POP-1, POP-4)", async () => {
    await renderLayer(["Wait, 1999 mp3!"]);

    expect(["Wait", "mp3"].map(takesPointer)).toEqual([true, true]);
    expect([",", " ", "1999", "!"].map(takesPointer)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});

describe("the highlight of a Word", () => {
  it("stays on the clicked Word, one translucent background behind all its style runs (POP-3, POP-15, SUB-41)", async () => {
    const harness = await renderLayer(["So <i>un</i><b>believ</b>able, so"]);
    expect(highlights()).toEqual([]);

    await click("believ");
    await park();

    expect(openedWord(harness)?.word).toEqual({
      text: "unbelievable",
      start: 3,
    });
    await expect.poll(highlights).toEqual(["unbelievable"]);
    expect(getComputedStyle(highlighted()[0]!).backgroundColor).toMatch(
      /^rgba\(\d+, \d+, \d+, 0\.\d+\)$/,
    );
  });

  it("is on that Word of that Cue and track only, moves with another click and goes with the pop-up", async () => {
    // Two Cues whose Words start at the same places.
    const same = ["no, no", "no, no."];
    const harness = await renderLayer(same, same);

    // The second Word of the first Cue of Track 1.
    await click("no", 1, 1);
    await park();
    await expect.poll(() => isAloneHighlighted("no", 1, 1)).toBe(true);

    await click("no", 2, 2);
    await park();
    await expect.poll(() => isAloneHighlighted("no", 2, 2)).toBe(true);

    harness.app.commands.run({ id: "pop.close" });
    await expect.poll(highlights).toEqual([]);
  });

  it("is on the whole Word under the pointer too, with no tooltip (POP-15)", async () => {
    await renderLayer(["So <i>un</i><b>believ</b>able, so"]);
    // The browser has a mouse, not a touch screen that another test left on.
    expect(matchMedia("(hover: hover)").matches).toBe(true);
    /** Hovers a point of the layer: the text is no element of its own. */
    const hover = (text: string) =>
      userEvent.hover(layer(), at(middleOf(text)));

    await hover("believ");
    await expect.poll(highlights).toEqual(["unbelievable"]);
    expect(layer().querySelector("[title]")).toBeNull();

    await park();
    await expect.poll(highlights).toEqual([]);

    await click("So");
    await hover("so");
    await expect.poll(highlights).toEqual(["So", "so"]);
  });

  it("does not follow the pointer where the device cannot hover", async () => {
    // The provider's types, which declare `send`, would bring the globals of
    // Node into the page code.
    const session = cdp() as unknown as {
      send(method: string, params: object): Promise<unknown>;
    };
    /** Makes the browser act as a touch screen, which cannot hover, or not. */
    const touch = (enabled: boolean) =>
      session.send("Emulation.setTouchEmulationEnabled", { enabled });
    await renderLayer(["Hello"]);
    await touch(true);
    try {
      expect(matchMedia("(hover: hover)").matches).toBe(false);

      await userEvent.hover(layer(), at(middleOf("Hello")));

      expect(layer().querySelector(":hover")).not.toBeNull();
      expect(highlights()).toEqual([]);
    } finally {
      await touch(false);
    }
  });
});
