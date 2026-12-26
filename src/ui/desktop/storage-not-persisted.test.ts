// The warning in the dictionary settings that the browser may delete what is
// stored (STORE-18).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { FakeStorageQuota } from "../../core/testing/fake-storage-quota.ts";
import { dictionaryNamed } from "../../core/testing/picked-dictionaries.ts";
import {
  dictionaryList,
  openSettings,
  settings,
} from "../shared/testing/dictionary-settings.ts";
import { renderDesktop } from "./testing/render-desktop.ts";

/** The warning in the settings, not the Notice of the same words. */
const warning = settings.getByText(
  "The browser may delete the dictionaries and saved progress when disk space is low. Install the app to help keep them.",
  { exact: true },
);

describe("storage that the browser has refused to keep", () => {
  it("is told in the settings, without a Notice, until it is granted (ERR-4)", async () => {
    const storageQuota = new FakeStorageQuota();
    storageQuota.refusePersist();
    const harness = await renderDesktop({ storageQuota });
    await openSettings(harness);
    await expect.element(warning).toBeVisible();
    expect(page.getByRole("status").elements()).toEqual([]);
    // The sign of a warning, behind the icon of the close button.
    const sign = settings.element().querySelectorAll("svg")[1]!;
    expect(getComputedStyle(sign).color).toBe("rgb(255, 216, 61)");

    storageQuota.grantPersist();
    await harness.importDictionaries(...dictionaryNamed("cs-en", "Czech"));

    await expect.element(dictionaryList).toBeVisible();
    expect(warning.elements()).toEqual([]);
  });
});
