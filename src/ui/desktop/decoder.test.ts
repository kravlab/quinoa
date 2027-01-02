// What the desktop UI shows about the decoder of old video formats (ADR 0005).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { describeDecoderAbout } from "../shared/testing/decoder-about-suite.ts";
import { describeDecoderOffer } from "../shared/testing/decoder-offer-suite.ts";
import { describeDecoderSettings } from "../shared/testing/decoder-settings-suite.ts";
import { aboutPanel } from "../shared/testing/settings.ts";
import { renderDesktop, renderPlaying } from "./testing/render-desktop.ts";

describeDecoderOffer(renderDesktop);
describeDecoderSettings(renderDesktop);
describeDecoderAbout(renderDesktop);

describe("the links of About with a video open, where the window takes keys", () => {
  it("are reached with Tab and followed with Enter, and the video plays on", async () => {
    const { app, engine } = await renderPlaying();
    app.commands.run({ id: "app.open-about" });
    await expect.element(aboutPanel).toBeVisible();
    const first = aboutPanel.getByRole("link").first().element();
    let followed = 0;
    first.addEventListener("click", (event) => {
      // No new tab in the test.
      event.preventDefault();
      followed += 1;
    });
    aboutPanel.getByRole("button", { name: "Close" }).element().focus();

    await userEvent.tab();

    await expect.element(first).toHaveFocus();
    expect(getComputedStyle(first).outlineStyle).toBe("solid");
    await userEvent.keyboard("{Enter}");
    expect(followed).toBe(1);
    expect(read(engine.playback).paused).toBe(false);
  });
});
