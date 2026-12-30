// The mute button and the volume slider of the desktop UI (PLAY-8). How volume
// and mute behave is tested in core.
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { button, outlineOf } from "../shared/testing/locators.ts";
import { renderPlayer } from "./testing/render-desktop.ts";

const slider = page.getByRole("slider", { name: "Volume" });

describe("the mute button", () => {
  it("turns the sound off and on, saying what a click does", async () => {
    const { engine } = await renderPlayer();
    const audible = outlineOf("Mute");

    await button("Mute").click();
    expect(engine.muted).toBe(true);
    // The icon shows that the sound is off.
    await expect.element(button("Unmute")).toBeVisible();
    expect(outlineOf("Unmute")).not.toBe(audible);

    await button("Unmute").click();
    expect(engine.muted).toBe(false);
    await expect.element(button("Mute")).toBeVisible();
  });
});

describe("the volume slider", () => {
  it("sets the volume, and with that turns the sound on (PLAY-26)", async () => {
    const { engine } = await renderPlayer();
    await button("Mute").click();

    await slider.fill("0.65");

    expect(engine).toMatchObject({ volume: 0.65, muted: false });
    await expect.element(slider).toHaveAttribute("aria-valuetext", "65 %");
  });

  it("leaves Left and Right to Cue navigation while focused (PLAY-15)", async () => {
    const harness = await renderPlayer(100_000);
    await harness.pickFile(1, srtFile("a.srt"));
    harness.app.commands.run({
      id: "play.set-volume",
      args: { volume: 0.5 },
    });
    // The slider shows the volume a tick after the app has it.
    await expect.element(slider).toHaveValue("0.5");
    slider.element().focus();

    await userEvent.keyboard("[ArrowRight]");
    expect(read(harness.engine.playback).timeMs).toBe(1_001);
    // Checked after each key, since a step there and back would hide both.
    expect(harness.engine.volume).toBe(0.5);
    harness.engine.seekTo(50_000);
    await userEvent.keyboard("[ArrowLeft]");

    expect(read(harness.engine.playback).timeMs).toBe(1_001);
    expect(harness.engine.volume).toBe(0.5);
    await expect.element(slider).toHaveValue("0.5");
  });

  it("follows the volume of the app, also while muted", async () => {
    const { app } = await renderPlayer();
    await expect.element(slider).toHaveValue("1");

    app.commands.run({ id: "play.toggle-mute" });
    app.commands.run({ id: "play.volume-step", args: { delta: -0.05 } });

    await expect.element(slider).toHaveValue("0.95");
    await expect.element(slider).toHaveAttribute("aria-valuetext", "95 %");
  });
});
