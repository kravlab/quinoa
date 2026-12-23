import { render } from "vitest-browser-svelte";

import { AppHarness } from "../../../core/testing/app-harness.ts";
import Desktop from "../Desktop.svelte";

/** Shows the desktop UI over the real core on its fakes (QA-1). */
export async function renderDesktop(): Promise<AppHarness> {
  const harness = new AppHarness();
  await render(Desktop, { app: harness.app });
  return harness;
}
