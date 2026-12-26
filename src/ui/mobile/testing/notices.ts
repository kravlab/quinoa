// How the tests of the mobile UI find the Notices on the screen, and swipe one.
import { page } from "vitest/browser";

import type { AppHarness } from "../../../core/testing/app-harness.ts";
import { pass } from "../../shared/testing/hiding-panel.ts";
import { renderPlayer } from "./render-mobile.ts";
import { move, SLOP_PX, touch } from "./touch.ts";

/** The warnings on the screen, from the top. */
export const warnings = () => page.getByRole("status").elements();

/**
 * The files the warnings on the screen name, from the top. The tests with a fake
 * time do not wait with `expect.element`: it moves the time on while it waits.
 */
export const ignoredFiles = () =>
  warnings().map((notice) => notice.textContent.split(": ")[1]?.trim());

/** The error on the screen, if there is one. */
export const errorNotice = () => page.getByRole("alert").elements()[0];

/** The mobile UI with one error Notice, which only a user closes. */
export async function renderError(): Promise<AppHarness> {
  const harness = await renderPlayer();
  await harness.open("a.mp4", "b.mp4");
  return harness;
}

/** How far the Notice is from its place, to the right. */
export const offset = () =>
  Math.round(errorNotice()!.getBoundingClientRect().left) - 8;

/** Moves a finger that lands on the Notice sideways until that is `px` away. */
export async function swipe(px: number): Promise<void> {
  await touch(errorNotice()!);
  await move({ x: Math.sign(px) * SLOP_PX });
  // Slowly: a fast finger flicks.
  await pass(1_000);
  await move({ x: px });
  await pass(1_000);
}

/** Moves the finger by `px` in the 48 ms of three frames. */
export async function flick(px: number): Promise<void> {
  for (let frame = 0; frame < 3; frame += 1) {
    await pass(16);
    await move({ x: px / 3 });
  }
}

/** Has every transition reach its end, which takes no part in the fake time. */
export function endTransitions(): void {
  for (const each of errorNotice()!.getAnimations()) each.finish();
}
