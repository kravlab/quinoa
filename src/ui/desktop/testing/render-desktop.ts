import { render } from "vitest-browser-svelte";

import { AppHarness } from "../../../core/testing/app-harness.ts";
import Desktop from "../Desktop.svelte";

/** How a test may change what the app is wired to. */
type Wiring = ConstructorParameters<typeof AppHarness>[0];

/** Shows the desktop UI over the real core on its fakes (QA-1). */
export async function renderDesktop(wiring?: Wiring): Promise<AppHarness> {
  const harness = new AppHarness(wiring);
  await render(Desktop, { app: harness.app });
  return harness;
}

/** The desktop UI with a video of `durationMs` open; null if it is unknown. */
export async function renderPlayer(
  durationMs: number | null = 10_000,
  wiring?: Wiring,
): Promise<AppHarness> {
  const harness = await renderDesktop(wiring);
  harness.nextOpen({ durationMs });
  await harness.open("a.mp4");
  return harness;
}
