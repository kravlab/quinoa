// The decoder of old video formats as the user meets it (ADR 0005): in the empty
// video area (UI-14) and in Settings (UI-13).
import type { Locator, Page } from "@playwright/test";

import { t } from "../../src/ui/shared/messages.ts";
import { chooseInAppMenu } from "./app-menu.ts";
import { dismiss } from "./controls.ts";
import { storedIn } from "./storage.ts";
import { expect } from "./test.ts";

/** What the video area shows while no video is open. */
export const emptyArea = (page: Page) => page.getByTestId("empty-area");

/** The question of the empty video area, whether to download the decoder. */
export const offer = (page: Page) =>
  emptyArea(page).getByText(t("old-formats.offer"));

/** The button "Download" of `scope`, whatever it downloads the decoder for. */
export const downloadButton = (scope: Locator) =>
  scope.getByRole("button", {
    name: t("command.app.download-decoder"),
    exact: true,
  });

/** The part of the open Settings about the decoder. */
export const decoderSetting = (page: Page) =>
  page.getByRole("group", { name: t("settings.decoder") });

/**
 * Demands that Settings shows the decoder in this state, and closes Settings
 * again. Once it does, the app knows how the device stands with the decoder.
 */
export async function expectDecoder(page: Page, state: "absent" | "present") {
  await chooseInAppMenu(page, "Settings");
  await expect(decoderSetting(page)).toContainText(
    t(`settings.decoder.${state}`),
  );
  await dismiss(page);
  await expect(decoderSetting(page)).toHaveCount(0);
}

/**
 * Waits until the app has stored that the question about the decoder is answered,
 * without which a reload could come before the write.
 */
export async function untilAnswerIsStored(page: Page) {
  await expect
    .poll(() => storedIn(page, "app-settings"))
    .toMatchObject([{ decoderOfferAnswered: true }]);
}

/**
 * Downloads the decoder with the "Download" of the question in the empty video
 * area, and waits until the device has it.
 */
export async function downloadOffered(page: Page) {
  await downloadButton(emptyArea(page)).click();
  // The question stays while the decoder downloads.
  await expect(offer(page)).toHaveCount(0);
  await expectDecoder(page, "present");
}
