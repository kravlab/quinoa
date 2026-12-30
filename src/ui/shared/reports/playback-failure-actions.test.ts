// The buttons of the failure shown over a video, of which each is there only
// while its command can do anything now (ERR-4, BUILD-19).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import { createValue, read } from "../../../core/observable.ts";
import { AppHarness } from "../../../core/testing/app-harness.ts";
import { recordingCommands } from "../testing/recording-commands.ts";
import PlaybackFailure from "./PlaybackFailure.svelte";

const retry = page.getByRole("button", { name: "Retry", exact: true });
const openFile = page.getByRole("button", { name: "Open file", exact: true });

describe("the failure of a video", () => {
  it("has the button of a command only while it is available", async () => {
    const harness = new AppHarness();
    await harness.open("a.mp4");
    harness.engine.fail(new Error("decode"));
    const retryable = createValue(false);
    const { calls, commands } = recordingCommands({ "play.retry": retryable });
    await render(PlaybackFailure, {
      playbackSession: read(harness.app.player.playbackSession)!,
      commands,
    });
    await expect.element(openFile).toBeVisible();
    expect(retry.elements()).toEqual([]);

    retryable.set(true);
    await retry.click();
    expect(calls).toEqual([{ id: "play.retry" }]);

    retryable.set(false);
    await expect.element(retry).not.toBeInTheDocument();
  });
});
