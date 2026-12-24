// The requests for an Encoding item that core tells the desktop UI about, from a
// Notice or from elsewhere (ERR-12, PLAY-10).
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import type { TrackNumber } from "../../core/subtitles/track-number.ts";
import { AppHarness } from "../../core/testing/app-harness.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import Desktop from "./Desktop.svelte";
import { encodingItem, encodingList } from "./testing/encoding.ts";
import {
  panelShown,
  pass,
  renderPlaying,
  useFakeTime,
} from "./testing/hiding-panel.ts";
import { renderPlayer } from "./testing/render-desktop.ts";
import { subtitlesButton, subtitlesMenu } from "./testing/subtitles-menu.ts";

const TRACKS = [
  { track: 1, other: 2 },
  { track: 2, other: 1 },
] as const;

/** Loads both tracks from files without a single Cue. */
async function loadUnparsable(harness: AppHarness) {
  await harness.pickFile(1, srtFile("track-1.srt", ""));
  await harness.pickFile(2, srtFile("track-2.srt", ""));
}

/** The "Change encoding" button of the Notice about a track. */
const changeInNotice = (track: TrackNumber) =>
  page
    .getByRole("alert")
    .filter({ hasText: `track-${track}.srt` })
    .getByRole("button", { name: "Change encoding" });

/** The list of one track is open, with the focus on the checked item. */
async function expectListOpen(track: TrackNumber) {
  await expect.element(subtitlesMenu).toBeVisible();
  await expect.element(encodingList(track)).toBeVisible();
  await expect.element(encodingItem(track, "Auto (UTF-8)")).toHaveFocus();
}

describe("Change encoding of a Notice", () => {
  it.each(TRACKS)(
    "opens the menu and the Encoding list of Track $track, not of Track $other",
    async ({ track, other }) => {
      const harness = await renderPlayer();
      await loadUnparsable(harness);

      await changeInNotice(track).click();

      await expectListOpen(track);
      await expect.element(encodingList(other)).not.toBeInTheDocument();
      await expect
        .element(subtitlesButton)
        .toHaveAttribute("aria-expanded", "true");
      await expect.element(changeInNotice(track)).not.toBeInTheDocument();
    },
  );
});

/** Asks for the Encoding item of a track, as the action of a code does. */
const ask = ({ app }: AppHarness, track: TrackNumber) =>
  app.commands.run({ id: "sub.open-encoding", args: { track } });

describe("requests that follow one another", () => {
  it.each(TRACKS)(
    "open the list of Track $track again after it was closed",
    async ({ track }) => {
      const harness = await renderPlayer();
      await loadUnparsable(harness);
      ask(harness, track);
      await expectListOpen(track);
      // Both the list and the menu, which leaves nothing to stand on.
      await userEvent.keyboard("[Escape][Escape]");
      await expect.element(subtitlesMenu).not.toBeInTheDocument();

      ask(harness, track);

      await expectListOpen(track);
    },
  );

  it.each(TRACKS)(
    "change the open list of Track $other to that of Track $track",
    async ({ track, other }) => {
      const harness = await renderPlayer();
      await loadUnparsable(harness);
      ask(harness, other);
      await expectListOpen(other);

      // With the focus in the list that is about to go.
      ask(harness, track);

      await expectListOpen(track);
      await expect.element(encodingList(other)).not.toBeInTheDocument();
    },
  );
});

describe("a request made before the UI followed the session", () => {
  it.each(TRACKS)(
    "is not carried out for Track $track, while the next one is",
    async ({ track }) => {
      const harness = new AppHarness();
      await harness.open("a.mp4");
      await loadUnparsable(harness);
      ask(harness, track);

      await render(Desktop, { app: harness.app });

      await expect.element(subtitlesButton).toBeVisible();
      await expect.element(subtitlesMenu).not.toBeInTheDocument();
      await subtitlesButton.click();
      await expect.element(subtitlesMenu).toBeVisible();
      await expect.element(encodingList(track)).not.toBeInTheDocument();

      ask(harness, track);

      await expectListOpen(track);
    },
  );
});

describe("a request in a video opened next", () => {
  it("is carried out too", async () => {
    const harness = await renderPlayer();
    await loadUnparsable(harness);
    ask(harness, 1);
    await expectListOpen(1);
    await userEvent.keyboard("[Escape][Escape]");

    await harness.open("b.mp4");
    await loadUnparsable(harness);
    ask(harness, 2);

    await expectListOpen(2);
  });
});

describe("a request while the panel is away during playback", () => {
  useFakeTime();

  // Enter brings no panel back by itself, unlike a press of the pointer.
  it.each(TRACKS)(
    "shows the panel with its full time, and the list of Track $track (PLAY-10)",
    async ({ track }) => {
      const harness = await renderPlaying();
      await loadUnparsable(harness);
      (changeInNotice(track).element() as HTMLElement).focus();
      await pass(3_000);
      expect(panelShown()).toBe(false);

      await userEvent.keyboard("[Enter]");

      expect(panelShown()).toBe(true);
      expect(subtitlesMenu.elements()).toHaveLength(1);
      expect(encodingList(track).elements()).toHaveLength(1);
      expect(document.activeElement).toBe(
        encodingItem(track, "Auto (UTF-8)").element(),
      );
      await pass(2_999);
      expect(panelShown()).toBe(true);
      await pass(1);
      expect(panelShown()).toBe(false);
    },
  );
});
