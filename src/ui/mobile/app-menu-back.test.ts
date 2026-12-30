// What the system Back action closes of the app menu, Settings and About (UI-12), on
// the CloseWatcher of the browser.
import { tick } from "svelte";
import { describe, expect, it } from "vitest";

import { read } from "../../core/observable.ts";
import {
  appMenu,
  appMenuButton,
  appMenuItem,
} from "../shared/testing/app-menu.ts";
import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { aboutPanel, settingsPanel } from "../shared/testing/settings.ts";
import { systemBack, watchBelow } from "./testing/back.ts";
import {
  renderMobile,
  renderPlayer,
  renderPlaying,
} from "./testing/render-mobile.ts";

describe("Back with the app menu open", () => {
  it.each([
    ["the control panel", () => renderPlayer()],
    ["the empty video area", () => renderMobile()],
  ])(
    "closes it in %s, and only it, with the focus on its button (UI-12)",
    async (_place, renderUi) => {
      const { app } = await renderUi();
      const reachedBelow = watchBelow();
      await appMenuButton.click();
      await expect.element(appMenu).toBeVisible();

      await systemBack();

      await expect.poll(() => appMenu.elements()).toEqual([]);
      expect(read(app.openPanel)).toBeNull();
      await expect.element(appMenuButton).toHaveFocus();
      expect(reachedBelow()).toBe(false);
      await systemBack();
      await expect.poll(reachedBelow).toBe(true);
    },
  );
});

describe("Back that closes the app menu while the video plays", () => {
  useFakeTime();

  it("is input: the panel has its full time after it (PLAY-10)", async () => {
    await renderPlaying();
    await appMenuButton.click();
    await pass(2_500);
    expect(appMenu.elements()).toHaveLength(1);

    await systemBack();
    await tick();
    expect(appMenu.elements()).toEqual([]);

    await pass(2_900);
    expect(panelShown()).toBe(true);
    await pass(100);
    expect(panelShown()).toBe(false);
  });
});

describe.each([
  ["Settings", settingsPanel],
  ["About", aboutPanel],
])("Back with %s open", (name, view) => {
  it("closes it, and only it, and nothing is left of the menu (UI-12)", async () => {
    const { app } = await renderPlayer();
    const reachedBelow = watchBelow();
    await appMenuButton.click();
    await appMenuItem(name).click();
    await expect.element(view).toBeVisible();

    await systemBack();

    await expect.poll(() => view.elements()).toEqual([]);
    expect(read(app.openPanel)).toBeNull();
    expect(reachedBelow()).toBe(false);
    await systemBack();
    await expect.poll(reachedBelow).toBe(true);
  });
});
