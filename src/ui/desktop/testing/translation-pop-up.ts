// How the tests of the desktop UI open the Translation pop-up, and find it and
// what is in it.
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";

import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
import {
  FakeTranslationSource,
  FakeTranslationSourceType,
} from "../../../core/testing/fake-translation-source.ts";
import { srtFile } from "../../../core/testing/srt-file.ts";
import { srtTextTogether } from "../../../core/testing/srt-text.ts";
import type { Article } from "../../../core/translation/translation-source.ts";
import { cuesOf } from "../../shared/testing/cues.ts";
import { at, middleOf } from "../../shared/testing/words.ts";
import { measured } from "./looks.ts";
import { renderPlayer } from "./render-desktop.ts";

/** The open Translation pop-up. */
export const popUp = page.getByRole("dialog");

/** The Word the open pop-up names. */
export const popUpWord = popUp.getByRole("heading", { level: 2 });

/** The button with exactly this name in the pop-up. */
export const popUpButton = (name: string) =>
  popUp.getByRole("button", { name, exact: true });

/** Where the open pop-up is in the window. */
export const popUpBox = () => popUp.element().getBoundingClientRect();

/** A Cue with this text, active from 1 s to 60 s. */
const cueWith = (text: string) =>
  srtTextTogether([text], { startMs: 1_000, endMs: 60_000 });

/**
 * The desktop UI in a window of 800 by 450 px, over a video of 100 s paused at
 * 2 s, whose tracks show Cues with these texts.
 */
export async function renderWithCues(
  { one = "Don't panic", two = "Keine Panik" } = {},
  wiring?: Parameters<typeof renderPlayer>[1],
) {
  await page.viewport(800, 450);
  const harness = await renderPlayer(100_000, wiring);
  await harness.pickFile(1, srtFile("a.srt", cueWith(one)));
  await harness.pickFile(2, srtFile("b.srt", cueWith(two)));
  harness.engine.seekTo(2_000);
  await expect.poll(cuesOf().texts).toHaveLength(2);
  // Track 1 moves above the control panel once that is measured.
  await measured();
  return harness;
}

/** The Tab with exactly this name. */
export const tab = (name: string) =>
  popUp.getByRole("tab", { name, exact: true });

/** What the chosen Tab shows. */
export const tabPanel = popUp.getByRole("tabpanel");

/** An app with these dictionaries connected, in the order of their Tabs. */
export const connected = (...sources: FakeTranslationSource[]) => ({
  translationSourceTypes: [new FakeTranslationSourceType(sources)],
});

/** An article under `headword`. */
export const article = (headword: string, body: string): Article => ({
  headword,
  contents: [{ contentType: "m", body }],
});

/** `renderWithCues` with the dictionary "English": a long article for "panic". */
export function renderWithLongArticle(
  texts?: Parameters<typeof renderWithCues>[0],
) {
  const dictionary = new FakeTranslationSource({ name: "English" });
  dictionary.setArticles("panic", [article("panic", "a line\n".repeat(80))]);
  return renderWithCues(texts, connected(dictionary));
}

/** Clicks the middle of `text`, which is within a Cue of `track`. */
export const clickText = (text: string, track: TrackNumber = 1) =>
  userEvent.click(page.getByRole("main"), at(middleOf(text, track)));

/**
 * The desktop UI with "panic" clicked and the dictionaries "English", "German" and
 * "Czech", whose lookups wait; German will find something, the others nothing.
 */
export async function withHeldLookups() {
  const [english, german, czech] = ["English", "German", "Czech"].map(
    (name) => new FakeTranslationSource({ id: name, name }),
  ) as [FakeTranslationSource, FakeTranslationSource, FakeTranslationSource];
  german.setArticles("panic", [article("panic", "die Panik")]);
  const all = [english, german, czech];
  for (const each of all) each.holdLookups();
  const type = new FakeTranslationSourceType(all);
  await renderWithCues({}, { translationSourceTypes: [type] });
  await clickText("panic");
  await expect.element(tabPanel).toHaveAccessibleName("English");
  return { type, english, german, czech };
}
