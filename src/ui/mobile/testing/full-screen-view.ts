// What the tests about the full-screen views of the mobile UI share: the dictionary
// settings, Settings and About (UI-9, ERR-8).
import { expect } from "vitest";
import { page, type Locator } from "vitest/browser";

import type { AppHarness } from "../../../core/testing/app-harness.ts";
import { measured } from "../../shared/testing/looks.ts";
import { loadBroken } from "../../shared/testing/track-marks.ts";

/** The Back button of `view`. */
export const backButtonOf = (view: Locator) =>
  view.getByRole("button", { name: "Back", exact: true });

/** Whether a finger at each of nine points spread over the screen hits `element`. */
export const hitAcrossScreen = (element: Element): boolean[] =>
  [0.01, 0.5, 0.99].flatMap((x) =>
    [0.01, 0.5, 0.99].map((y) =>
      element.contains(
        document.elementFromPoint(x * innerWidth, y * innerHeight),
      ),
    ),
  );

/** Shows this many error Notices, of up to three, which stay until closed. */
export async function showErrors(
  harness: AppHarness,
  count: number,
): Promise<void> {
  // A long name makes the Notice as high as they come.
  const name = "a long file name ".repeat(6);
  if (count > 1) await loadBroken(harness, 1, "sub.unparsable", name);
  if (count > 2) await loadBroken(harness, 2, "sub.unparsable", name);
  harness.app.reportUnexpectedError(new Error("bug"));
  await expect
    .poll(() => page.getByRole("alert").elements())
    .toHaveLength(count);
  await measured();
}

/** What a finger hits in the middle of `element` as it is, with no scroll to it. */
export function hitIn(element: Element): Element | null {
  const { x, y, width, height } = element.getBoundingClientRect();
  return document.elementFromPoint(x + width / 2, y + height / 2);
}
