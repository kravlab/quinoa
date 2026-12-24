// The one open list of the Subtitles menu, among the items of both tracks
// (PLAY-27).
import { describe, expect, it } from "vitest";

import { SubtitlesMenuState } from "./subtitles-menu.svelte.ts";

describe("the open list of the Subtitles menu", () => {
  it("is one at a time, also among the items of one track", () => {
    const menu = new SubtitlesMenuState();
    menu.openList(1, "encoding");

    menu.openList(1, "source");

    expect(menu.isListOpen(1, "source")).toBe(true);
    expect(menu.isListOpen(1, "encoding")).toBe(false);
  });

  it("stays open when the list of another item of its track is closed", () => {
    const menu = new SubtitlesMenuState();
    menu.openList(1, "source");

    menu.closeList(1, "target");

    expect(menu.isListOpen(1, "source")).toBe(true);
  });
});
