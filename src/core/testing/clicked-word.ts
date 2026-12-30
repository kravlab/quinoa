// What the tests about the Translation pop-up share: a video with Words on the
// screen, and the clicks on them.
import type { CommandCall } from "../commands.ts";
import { read } from "../observable.ts";
import type { PopUpTab } from "../translation/pop-up-tabs.ts";
import type { PopUp } from "../translation/pop-up.ts";
import type { TrackNumber } from "../subtitles/track-number.ts";
import { splitWords, type ClickedWord } from "../subtitles/words.ts";
import { AppHarness, settled } from "./app-harness.ts";
import { playbackSessionOf } from "./open-video.ts";
import { srtFile } from "./srt-file.ts";
import { srtText } from "./srt-text.ts";

/** An SRT text of two Cues, from 1 s to 3 s and from 4 s to 6 s. */
export const cues = (first: string, second: string) =>
  srtText([
    { startMs: 1000, endMs: 3000, text: first },
    { startMs: 4000, endMs: 6000, text: second },
  ]);

/**
 * The app with a video of 10 s paused at 2 s, where Track 1 shows "Don't panic"
 * and Track 2 "Keine Panik"; at 5 s they show "Go home" and "Geh heim".
 */
export async function withWords(
  options?: ConstructorParameters<typeof AppHarness>[0],
): Promise<AppHarness> {
  const harness = new AppHarness(options);
  await harness.open(
    "Episode 1.mp4",
    srtFile("Episode 1.srt", cues("Don't panic", "Go home")),
  );
  await harness.pickFile(
    2,
    srtFile("two.srt", cues("Keine Panik", "Geh heim")),
  );
  harness.engine.seekTo(2000);
  return harness;
}

/** The Word `text` of a Cue that `track` shows now. */
export function wordOnScreen(
  harness: AppHarness,
  text: string,
  track: TrackNumber = 1,
): ClickedWord {
  for (const cue of read(harness.track(track).activeCues)) {
    for (const { word } of splitWords(cue)) {
      if (word?.text === text) return { track, cue, word };
    }
  }
  throw new Error(`Track ${track} does not show "${text}" now.`);
}

/** Clicks the Word `text` that `track` shows now, and gives it. */
export function clickWord(
  harness: AppHarness,
  text: string,
  track: TrackNumber = 1,
): ClickedWord {
  const word = wordOnScreen(harness, text, track);
  harness.app.commands.run({ id: "pop.open", args: { word } });
  return word;
}

/**
 * Clicks the Word `text` of Track 1, which every enabled dictionary is searched
 * for, and lets its lookups go as far as they can.
 */
export async function lookUp(
  harness: AppHarness,
  text = "panic",
): Promise<void> {
  clickWord(harness, text);
  await settled();
}

/**
 * The id of the Tab that is open until the user chooses one, of the pop-up that
 * the test expects to be open.
 */
export const openTabOf = (harness: AppHarness) =>
  read(popUpOf(harness)!.openTab);

/**
 * What runs the command of `call` in an app, so that a table of cases can name
 * what a user does before there is an app to do it in.
 */
export const runs =
  (call: CommandCall) =>
  ({ app }: AppHarness): void =>
    app.commands.run(call);

/** The Translation pop-up of the open Playback session; null while it is closed. */
export const popUpOf = (harness: AppHarness): PopUp | null =>
  read(playbackSessionOf(harness).popUp);

/** The Tabs that the pop-up, which the test expects to be open, has now. */
export function tabsOf(harness: AppHarness): readonly PopUpTab[] {
  const popUp = popUpOf(harness);
  if (!popUp) throw new Error("The Translation pop-up is closed.");
  return read(popUp.tabs);
}
