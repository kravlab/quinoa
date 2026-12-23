// The key table of the desktop UI (UI-6, Appendix B).
import { describe, expect, it } from "vitest";

import { commandOfKey } from "./bindings.ts";

describe("commandOfKey", () => {
  it("binds Space to play/pause", () => {
    expect(
      commandOfKey(new KeyboardEvent("keydown", { code: "Space" })),
    ).toEqual({ id: "play.toggle" });
  });

  it.each(["ctrlKey", "altKey", "metaKey", "shiftKey"])(
    "leaves Space with %s to the browser",
    (modifier) => {
      expect(
        commandOfKey(
          new KeyboardEvent("keydown", { code: "Space", [modifier]: true }),
        ),
      ).toBeUndefined();
    },
  );

  it("knows no command for a key without a binding", () => {
    expect(
      commandOfKey(new KeyboardEvent("keydown", { code: "KeyQ" })),
    ).toBeUndefined();
  });
});
