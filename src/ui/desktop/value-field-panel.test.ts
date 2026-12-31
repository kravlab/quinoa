// The control panel of the desktop UI while a value of the Subtitles menu is
// typed during playback (PLAY-10, PLAY-13).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import {
  rowButton,
  subtitlesButton,
  subtitlesMenu,
  valueButton,
  valueField,
} from "../shared/testing/subtitles-menu.ts";
import { renderPlayerWithTracks } from "./testing/render-desktop.ts";

useFakeTime();

describe("the panel and the menu during playback", () => {
  it("stay while the field is open, and 3 s longer", async () => {
    const { engine } = await renderPlayerWithTracks({ durationMs: 100_000 });
    await engine.play();
    await tick();
    await subtitlesButton.click();
    await valueButton(1, "Subtitle offset").click();
    await userEvent.keyboard("23");

    await pass(60_000);

    expect(panelShown()).toBe(true);
    expect(valueField(1, "Subtitle offset").elements()).toHaveLength(1);

    await userEvent.keyboard("[Enter]");
    await pass(2_999);
    expect(panelShown()).toBe(true);
    expect(subtitlesMenu.elements()).toHaveLength(1);
    await pass(1);
    expect(panelShown()).toBe(false);
  });
  it("go 3 s after the track of the open field was unloaded from elsewhere", async () => {
    const { app, engine } = await renderPlayerWithTracks({
      durationMs: 100_000,
    });
    await engine.play();
    await tick();
    await subtitlesButton.click();
    await valueButton(1, "Subtitle offset").click();
    await pass(60_000);

    app.commands.run({ id: "sub.unload", args: { track: 1 } });
    await tick();
    expect(document.activeElement).toBe(rowButton(1, "Pick file").element());

    await pass(2_999);
    expect(panelShown()).toBe(true);
    await pass(1);
    expect(panelShown()).toBe(false);
  });
});
