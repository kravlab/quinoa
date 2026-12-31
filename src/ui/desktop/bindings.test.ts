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
    ["ArrowLeft", {}, { id: "cue.previous" }],
    ["ArrowRight", {}, { id: "cue.next" }],
    ["Backspace", {}, { id: "cue.start-of-current" }],
    ["ArrowUp", {}, { id: "play.volume-step", args: { delta: 0.05 } }],
    ["ArrowDown", {}, { id: "play.volume-step", args: { delta: -0.05 } }],
    ["KeyM", {}, { id: "play.toggle-mute" }],
    ["KeyA", {}, { id: "play.next-audio-track" }],
    ["KeyF", {}, { id: "play.toggle-fullscreen" }],
    ["Escape", {}, { id: "app.escape" }],
    ["Digit1", {}, { id: "sub.toggle-visible", args: { track: 1 } }],
    ["Digit2", {}, { id: "sub.toggle-visible", args: { track: 2 } }],
    ["BracketLeft", {}, { id: "play.speed-step", args: { steps: -1 } }],
    ["BracketRight", {}, { id: "play.speed-step", args: { steps: 1 } }],
    ["KeyZ", {}, { id: "sub.offset-step", args: { track: 1, ms: -100 } }],
    ["KeyX", {}, { id: "sub.offset-step", args: { track: 1, ms: 100 } }],
    [
      "KeyZ",
      { shiftKey: true },
      { id: "sub.offset-step", args: { track: 2, ms: -100 } },
    ],
    [
      "KeyX",
      { shiftKey: true },
      { id: "sub.offset-step", args: { track: 2, ms: 100 } },
    ],
  ])("binds %s %o (PLAY-15)", (code, modifiers, command) => {
    expect(commandOf({ code, ...modifiers })).toEqual(command);
  });

  it.each(["ctrlKey", "altKey", "metaKey"])(
    "leaves Z and X with %s to the browser",
    (modifier) => {
      for (const code of ["KeyZ", "KeyX"]) {
        expect(commandOf({ code, [modifier]: true })).toBeUndefined();
        expect(
          commandOf({ code, shiftKey: true, [modifier]: true }),
        ).toBeUndefined();
      }
    },
  );

  it.each(["ctrlKey", "altKey", "metaKey", "shiftKey"])(
    "leaves Space with %s to the browser",
    (modifier) => {
      expect(commandOf({ code: "Space", [modifier]: true })).toBeUndefined();
    },
  );

  it.each(["ctrlKey", "altKey", "metaKey", "shiftKey"])(
    "leaves A with %s to the browser",
    (modifier) => {
      expect(commandOf({ code: "KeyA", [modifier]: true })).toBeUndefined();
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

  it.each(["altKey", "metaKey", "shiftKey"])(
    "leaves Left and Right with %s to the browser",
    (modifier) => {
      for (const code of ["ArrowLeft", "ArrowRight"]) {
        expect(commandOf({ code, [modifier]: true })).toBeUndefined();
      }
    },
  );

  it.each(["ctrlKey", "altKey", "metaKey", "shiftKey"])(
    "leaves Backspace with %s to the browser",
    (modifier) => {
      expect(
        commandOf({ code: "Backspace", [modifier]: true }),
      ).toBeUndefined();
    },
  );

  it.each(["KeyQ", "Delete"])("knows no command for %s", (code) => {
    expect(commandOf({ code })).toBeUndefined();
  });
});

describe("repeatsWhileHeld", () => {
  it.each<[CommandId, boolean]>([
    ["play.seek-step", true],
    ["play.volume-step", true],
    ["sub.offset-step", true],
    ["cue.previous", true],
    ["cue.next", true],
    ["cue.start-of-current", false],
    ["sub.offset-reset", false],
    ["sub.set-frame-rate", false],
    ["play.speed-step", false],
    ["play.toggle", false],
    ["play.stop", false],
    ["play.toggle-mute", false],
    ["play.next-audio-track", false],
    ["play.toggle-fullscreen", false],
    ["app.escape", false],
    ["sub.toggle-visible", false],
  ])("says of %s: %s", (id, repeats) => {
    expect(repeatsWhileHeld(id)).toBe(repeats);
  });
});
