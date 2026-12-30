// The desktop UI that the tests of the dictionary settings start from.
import { page } from "vitest/browser";

import type { AppHarness } from "../../../core/testing/app-harness.ts";
import {
  damagedAtStart,
  openWithFoundDamaged,
} from "../../shared/testing/damaged-dictionaries.ts";
import {
  openSettings,
  openWithDictionaries,
} from "../../shared/testing/dictionary-settings.ts";
import { renderDesktop } from "./render-desktop.ts";
import { renderWithCues } from "./render-pop-up.ts";

/** The open settings with imported dictionaries of these names, in this order. */
export async function renderDictionaries(
  ...names: string[]
): Promise<AppHarness> {
  await page.viewport(800, 450);
  const harness = await renderDesktop();
  await openWithDictionaries(harness, ...names);
  return harness;
}

/**
 * The open settings with dictionaries of these names, the first of which a lookup
 * has found damaged.
 */
export async function renderFoundDamaged(
  ...names: string[]
): Promise<AppHarness> {
  const harness = await renderWithCues();
  await openWithFoundDamaged(harness, ...names);
  return harness;
}

/**
 * The open settings of a visit with dictionaries of these names, the first of which
 * was damaged when it began.
 */
export async function renderDamagedAtStart(
  ...names: string[]
): Promise<AppHarness> {
  await page.viewport(800, 450);
  const harness = await renderDesktop(await damagedAtStart(...names));
  await openSettings(harness);
  return harness;
}
