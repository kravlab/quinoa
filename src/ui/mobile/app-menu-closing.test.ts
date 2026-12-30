// What a finger closes the app menu of the mobile UI with, and that it goes with
// the control panel for good (UI-9, PLAY-10, PLAY-28).
import { describe, expect, it, onTestFinished } from "vitest";
import { page } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { appMenu, appMenuButton } from "../shared/testing/app-menu.ts";
import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { button } from "../shared/testing/locators.ts";
import { renderPlaying } from "./testing/render-mobile.ts";
import { tap } from "./testing/touch.ts";

useFakeTime();

/** What a finger hits at the top left of the video, beside every control. */
const videoCorner = () => document.elementFromPoint(5, 5)!;

/** Whether the app menu is open; the tests with a fake time do not wait. */
const menuOpen = () => appMenu.elements().length === 1;

describe("a tap on the video", () => {
  // The events of these fingers move no focus, as a browser may leave it.
  it("closes the open app menu, and only shows the panel (UI-9, PLAY-28)", async () => {
    await page.viewport(360, 740);
    const { app, engine } = await renderPlaying();
    await tap(appMenuButton.element());
    expect(menuOpen()).toBe(true);
    await pass(2_000);

    await tap(videoCorner());

    expect(menuOpen()).toBe(false);
    expect(read(app.openPanel)).toBeNull();
    expect(read(engine.playback).paused).toBe(false);
    await pass(2_999);
    expect(panelShown()).toBe(true);
    await pass(1);
    expect(panelShown()).toBe(false);
  });
});

describe("a tap on another control", () => {
  it("closes the open app menu and works as ever (UI-9)", async () => {
    const { engine } = await renderPlaying();
    await tap(appMenuButton.element());
    expect(menuOpen()).toBe(true);

    await tap(button("Pause").element());

    expect(menuOpen()).toBe(false);
    expect(read(engine.playback).paused).toBe(true);
  });
});

describe("a second tap on the app menu button", () => {
  it("closes the menu, which stays closed (UI-9)", async () => {
    await renderPlaying();
    await tap(appMenuButton.element());
    expect(menuOpen()).toBe(true);

    await tap(appMenuButton.element());

    expect(menuOpen()).toBe(false);
  });
});

/**
 * Has the test do without the event about the focus of an element that leaves the
 * page: Chrome sends one, and the standard has none.
 */
function withholdFocusout(): void {
  /** Keeps the event from every listener after this one. */
  const withhold = (event: Event) => event.stopImmediatePropagation();
  window.addEventListener("focusout", withhold, { capture: true });
  onTestFinished(() =>
    window.removeEventListener("focusout", withhold, { capture: true }),
  );
}

describe("the control panel that goes", () => {
  it("takes the open app menu with it for good (UI-9, PLAY-10)", async () => {
    const { app } = await renderPlaying();
    await tap(appMenuButton.element());
    withholdFocusout();

    await pass(3_000);
    expect(panelShown()).toBe(false);
    expect(read(app.openPanel)).toBeNull();
    await tap(videoCorner());

    expect(panelShown()).toBe(true);
    expect(menuOpen()).toBe(false);
  });
});
