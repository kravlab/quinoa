// How the tests of a UI show it over the real core on its fakes (QA-1).
import { tick, type Component } from "svelte";
import { render } from "vitest-browser-svelte";

import type { App } from "../../../core/app.ts";
import type { AudioTrack } from "../../../core/audio/audio-track.ts";
import { createNotices, type Notices } from "../../../core/notices.ts";
import { AppHarness } from "../../../core/testing/app-harness.ts";
import { srtFile } from "../../../core/testing/srt-file.ts";

/** How a test may change what the app is wired to. */
type Wiring = ConstructorParameters<typeof AppHarness>[0];

/** The states that the tests start from, of the UI whose root component is `Ui`. */
export function statesOf(Ui: Component<{ app: App }>) {
  /** The UI with no video open. */
  async function renderEmpty(wiring?: Wiring): Promise<AppHarness> {
    const harness = new AppHarness(wiring);
    await render(Ui, { app: harness.app });
    return harness;
  }

  /**
   * The UI with Notices that the test adds and changes itself, for one that is not
   * about what makes core report them; their actions run the commands of the app.
   */
  async function renderWithNotices(): Promise<{
    harness: AppHarness;
    notices: Notices;
  }> {
    const harness = new AppHarness();
    const notices = createNotices();
    await render(Ui, { app: { ...harness.app, notices } });
    return { harness, notices };
  }

  /** The UI with a video of `durationMs` open; null if it is unknown. */
  async function renderPlayer(
    durationMs: number | null = 10_000,
    wiring?: Wiring,
  ): Promise<AppHarness> {
    const harness = await renderEmpty(wiring);
    harness.nextOpen({ durationMs });
    await harness.open("a.mp4");
    return harness;
  }

  /**
   * The UI with a video open, as `renderPlayer` shows it, and a file loaded as
   * each track: `names` are those of the files of Track 1 and Track 2.
   */
  async function renderPlayerWithTracks({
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

  /** The UI with a video of 100 s open that has these Audio tracks. */
  async function renderPlayerWithAudio(
    audioTracks: readonly AudioTrack[],
  ): Promise<AppHarness> {
    const harness = await renderEmpty();
    harness.nextOpen({ durationMs: 100_000, audioTracks });
    await harness.open("a.mp4");
    return harness;
  }

  /** The UI with a video that has just started to play. */
  async function renderPlaying(): Promise<AppHarness> {
    const harness = await renderPlayer(100_000);
    await harness.engine.play();
    await tick();
    return harness;
  }

  return {
    renderEmpty,
    renderPlayer,
    renderPlayerWithAudio,
    renderPlayerWithTracks,
    renderPlaying,
    renderWithNotices,
  };
}
