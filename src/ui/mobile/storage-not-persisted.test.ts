// The Install button of the warning that the browser may delete what is stored, in
// the mobile UI (STORE-18, BUILD-19). The warning itself is tested with the desktop
// UI, which shares it.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { FakeStorageQuota } from "../../core/testing/fake-storage-quota.ts";
import { dictionaryNamed } from "../../core/testing/picked-dictionaries.ts";
import {
  openSettings,
  settings,
} from "../shared/testing/dictionary-settings.ts";
import { renderMobile } from "./testing/render-mobile.ts";

/** The mobile UI where the browser refuses to keep what is stored. */
async function renderRefused() {
  const storageQuota = new FakeStorageQuota();
  storageQuota.refusePersist();
  return renderMobile({ storageQuota });
}

describe("the Install button of the warning (STORE-18, BUILD-19)", () => {
  it("is in the dictionary settings while the browser offers it, and asks during the tap", async () => {
    const harness = await renderRefused();
    await openSettings(harness);
    const install = settings.getByRole("button", {
      name: "Install",
      exact: true,
    });
    expect(install.elements()).toEqual([]);

    harness.appInstaller.offer();
    await expect.element(install).toBeVisible();
    // Returns once the click is over, unlike a click of Playwright.
    (install.element() as HTMLElement).click();

    expect(harness.appInstaller.prompts).toBe(1);
    await expect.element(install).not.toBeInTheDocument();
  });

  it("is in the Notice about a refusal before an import", async () => {
    const harness = await renderRefused();
    harness.appInstaller.offer();

    await harness.importDictionaries(...dictionaryNamed("cs-en", "Czech"));

    const install = page
      .getByRole("status")
      .getByRole("button", { name: "Install", exact: true });
    await expect.element(install).toBeVisible();
    (install.element() as HTMLElement).click();
    expect(harness.appInstaller.prompts).toBe(1);
  });
});
