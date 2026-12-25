// How the Words of Quinoa's subtitle layer look and behave under the mouse: the
// text stays as without them, and the desktop pop-up finds its anchors (SUB-41,
// POP-16).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { cuesOf } from "./testing/cues.ts";
import { at, layer, middleOf, renderLayer } from "./testing/words.ts";

/**
 * Each visible character of the text of `block` with where it is drawn. A space
 * where a line wraps has no box of its own to compare.
 */
function characters(block: Element) {
  const boxes: { character: string; x: number; y: number }[] = [];
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    [...(node as Text).data].forEach((character, offset) => {
      if (character.trim() === "") return;
      const range = document.createRange();
      range.setStart(node, offset);
      range.setEnd(node, offset + 1);
      const { x, y } = range.getBoundingClientRect();
      boxes.push({ character, x, y });
    });
  }
  return boxes;
}

describe("the text of a Cue with Words", () => {
  it("lies where the same text without them would, with the same outline (SUB-41)", async () => {
    const text = `Don't panic, mother-in-law: ${"very ".repeat(30)}${"a".repeat(90)}!\nAVAV 1999`;
    await renderLayer([text]);
    const cue = cuesOf(1).blocks()[0]!;
    const withWords = characters(cue);
    const outlines = [...cue.querySelectorAll("*")].map(
      (element) => getComputedStyle(element).textShadow,
    );
    const plain = cue.cloneNode() as Element;
    plain.textContent = text;

    cue.replaceWith(plain);

    const without = characters(plain);
    expect(withWords.map(({ character }) => character)).toEqual(
      without.map(({ character }) => character),
    );
    const moved = withWords.map(({ x, y }, index) =>
      Math.hypot(x - without[index]!.x, y - without[index]!.y),
    );
    // Less than the rounding of a box cut in two, and far less than any room
    // that a Word would take.
    expect(Math.max(...moved)).toBeLessThan(0.5);
    const outline = getComputedStyle(plain).textShadow;
    expect(outline).not.toBe("none");
    expect(new Set(outlines)).toEqual(new Set([outline]));
    plain.replaceWith(cue);
  });
});

/** The anchors of the layer: the name of each and the text it stands around. */
const anchors = () =>
  [...layer().querySelectorAll("*")].flatMap((element) => {
    const name = getComputedStyle(element).getPropertyValue("anchor-name");
    return name === "none" ? [] : [[name, element.textContent.trim()]];
  });

describe("the anchors of the desktop pop-up", () => {
  it("are on the clicked Word and on its whole Cue, and nowhere else (POP-16)", async () => {
    const harness = await renderLayer(["Hello there"], ["no\nyes"]);
    expect(anchors()).toEqual([]);

    await userEvent.click(layer(), at(middleOf("there")));
    await expect.poll(anchors).toEqual([
      ["--clicked-cue", "Hello there"],
      ["--clicked-word", "there"],
    ]);

    await userEvent.click(layer(), at(middleOf("yes", 2)));
    await expect.poll(anchors).toEqual([
      ["--clicked-cue", "no\nyes"],
      ["--clicked-word", "yes"],
    ]);

    harness.app.commands.run({ id: "pop.close" });
    await expect.poll(anchors).toEqual([]);
  });
});

describe("a Word under the mouse", () => {
  /** The cursor over the middle of `text` on Track 1. */
  function cursorOver(text: string): string {
    const { x, y } = middleOf(text);
    return getComputedStyle(document.elementFromPoint(x, y)!).cursor;
  }

  it("has the cursor of what can be clicked", async () => {
    await renderLayer(["<i>Hel</i>lo there"]);

    expect(["Hel", "there"].map(cursorOver)).toEqual(["pointer", "pointer"]);
  });

  it("is not selected by a double click", async () => {
    await renderLayer(["Hello there"]);
    getSelection()!.removeAllRanges();

    await userEvent.dblClick(layer(), at(middleOf("there")));

    expect(getSelection()!.toString()).toBe("");
  });
});
