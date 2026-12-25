import { render } from "vitest-browser-svelte";

import { AppHarness } from "../../../core/testing/app-harness.ts";
import { srtFile } from "../../../core/testing/srt-file.ts";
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

/**
 * The desktop UI with a video open, as `renderPlayer` shows it, and a file
 * loaded as each track: `names` are those of the files of Track 1 and Track 2.
 */
export async function renderPlayerWithTracks({
  durationMs,
  names: [first, second] = ["one.srt", "two.srt"],
}: {
  durationMs?: number;
  names?: readonly [string, string];
} = {}): Promise<AppHarness> {
  const harness = await renderPlayer(durationMs);
  await harness.pickFile(1, srtFile(first));
  await harness.pickFile(2, srtFile(second));
  return harness;
}
