// What makes the mobile UI answer a finger as an app does and not as a page: the
// global styles of touch.css, read as the browser applies them.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { button } from "../shared/testing/locators.ts";
import { renderPlayer } from "./testing/render-mobile.ts";

/** The value of a property as the browser applies it to `element`. */
const styleOf = (element: Element, property: string) =>
  getComputedStyle(element).getPropertyValue(property);

describe("the page of the mobile UI", () => {
  it("is not pulled to reload, nor are its texts enlarged on its side", async () => {
    await renderPlayer();
    const root = document.documentElement;

    expect(styleOf(root, "overscroll-behavior")).toBe("none");
    expect(styleOf(root, "text-size-adjust")).toBe("100%");
  });
});

describe("a control", () => {
  it("is pressed at once, without selecting what it says", async () => {
    await renderPlayer();
    const open = button("Open").element();

    expect(styleOf(open, "touch-action")).toBe("manipulation");
    expect(styleOf(open, "user-select")).toBe("none");
  });

  it("shows that it is pressed by its own look, not by the browser's", async () => {
    await renderPlayer();
    const play = button("Play");
    /** What lies over the ground of the button. */
    const layer = () => styleOf(play.element(), "background-image");
    expect(layer()).toBe("none");
    expect(styleOf(play.element(), "-webkit-tap-highlight-color")).toBe(
      "rgba(0, 0, 0, 0)",
    );

    // Read as the button is pressed, however long the browser takes to get there.
    let whenPressed = "none";
    /** Keeps the layer as it is at the moment of the press. */
    const readAtPress = () => (whenPressed = layer());
    play.element().addEventListener("pointerdown", readAtPress, { once: true });
    await play.click();

    expect(whenPressed).not.toBe("none");
  });

  it("is dragged along by the browser itself when it is a slider", async () => {
    await renderPlayer();
    const slider = page.getByRole("slider").element();
    const plain = document.createElement("input");
    plain.type = "range";
    document.body.append(plain);
    const expected = styleOf(plain, "touch-action");
    plain.remove();

    // A page that may be moved sideways would take the finger from the slider.
    expect(styleOf(slider, "touch-action")).toBe(expected);
  });
});
