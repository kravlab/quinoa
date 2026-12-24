// The mute button and the volume slider of the desktop UI (PLAY-8). How volume
// and mute behave is tested in core.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { renderPlayer } from "./testing/render-desktop.ts";

const button = (name: string) =>
  page.getByRole("button", { name, exact: true });

const slider = page.getByRole("slider", { name: "Volume" });

/** The outline of the icon that a button shows. */
const outlineOf = (name: string) =>
  button(name).element().querySelector("path")?.getAttribute("d");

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

  it("follows the volume of the app, also while muted", async () => {
    const { app } = await renderPlayer();
    await expect.element(slider).toHaveValue("1");

    app.commands.run({ id: "play.toggle-mute" });
    app.commands.run({ id: "play.volume-step", args: { delta: -0.05 } });

    await expect.element(slider).toHaveValue("0.95");
    await expect.element(slider).toHaveAttribute("aria-valuetext", "95 %");
  });
});
