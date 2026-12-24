// The key table of the desktop UI (UI-6, Appendix B).
import { describe, expect, it } from "vitest";

import type { CommandId } from "../../core/commands.ts";
import { commandOfKey, repeatsWhileHeld } from "./bindings.ts";

/** The command of a key pressed with these properties of its keydown event. */
const commandOf = (init: KeyboardEventInit) =>
  commandOfKey(new KeyboardEvent("keydown", init));

describe("commandOfKey", () => {
  // Every row of Appendix B whose command exists, in its order.
  it.each([
    ["Space", {}, { id: "play.toggle" }],
    ["KeyS", {}, { id: "play.stop" }],
    [
      "ArrowLeft",
      { ctrlKey: true },
      { id: "play.seek-step", args: { ms: -5000 } },
    ],
    [
      "ArrowRight",
      { ctrlKey: true },
      { id: "play.seek-step", args: { ms: 5000 } },
    ],
    ["ArrowUp", {}, { id: "play.volume-step", args: { delta: 0.05 } }],
    ["ArrowDown", {}, { id: "play.volume-step", args: { delta: -0.05 } }],
    ["KeyM", {}, { id: "play.toggle-mute" }],
    ["KeyF", {}, { id: "play.toggle-fullscreen" }],
    ["Escape", {}, { id: "app.escape" }],
    ["Digit1", {}, { id: "sub.toggle-visible", args: { track: 1 } }],
    ["Digit2", {}, { id: "sub.toggle-visible", args: { track: 2 } }],
    ["BracketLeft", {}, { id: "play.speed-step", args: { steps: -1 } }],
    ["BracketRight", {}, { id: "play.speed-step", args: { steps: 1 } }],
  ])("binds %s %o (PLAY-15)", (code, modifiers, command) => {
    expect(commandOf({ code, ...modifiers })).toEqual(command);
  });

  it.each(["ctrlKey", "altKey", "metaKey", "shiftKey"])(
    "leaves Space with %s to the browser",
    (modifier) => {
      expect(commandOf({ code: "Space", [modifier]: true })).toBeUndefined();
    },
  );

  it.each(["ctrlKey", "altKey", "metaKey", "shiftKey"])(
    "leaves 1 and 2 with %s to the browser",
    (modifier) => {
      for (const code of ["Digit1", "Digit2"]) {
        expect(commandOf({ code, [modifier]: true })).toBeUndefined();
      }
    },
  );

  // Plain Left and Right are for Cues, and for a focused slider until then.
  it.each(["KeyQ", "ArrowLeft", "ArrowRight"])(
    "knows no command for %s",
    (code) => {
      expect(commandOf({ code })).toBeUndefined();
    },
  );
});

describe("repeatsWhileHeld", () => {
  it.each<[CommandId, boolean]>([
    ["play.seek-step", true],
    ["play.volume-step", true],
    ["play.speed-step", false],
    ["play.toggle", false],
    ["play.stop", false],
    ["play.toggle-mute", false],
    ["play.toggle-fullscreen", false],
    ["app.escape", false],
    ["sub.toggle-visible", false],
  ])("says of %s: %s", (id, repeats) => {
    expect(repeatsWhileHeld(id)).toBe(repeats);
  });
});
