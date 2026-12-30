// How the tests of the UI open the Translation pop-up, and find it and what is in
// it.
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";

import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
import type { AppHarness } from "../../../core/testing/app-harness.ts";
import {
  FakeTranslationSource,
  FakeTranslationSourceType,
} from "../../../core/testing/fake-translation-source.ts";
import { srtFile } from "../../../core/testing/srt-file.ts";
import { srtTextTogether } from "../../../core/testing/srt-text.ts";
import type { Article } from "../../../core/translation/translation-source.ts";
import { cuesOf } from "./cues.ts";
import { measured } from "./looks.ts";
import { at, middleOf } from "./words.ts";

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
 * Loads Cues with these texts as the tracks of the open video, which has to be
 * longer than 2 s, and goes to 2 s, where they show.
 */
export async function showCues(
  harness: AppHarness,
  { one = "Don't panic", two = "Keine Panik" } = {},
): Promise<void> {
  await harness.pickFile(1, srtFile("a.srt", cueWith(one)));
  await harness.pickFile(2, srtFile("b.srt", cueWith(two)));
  harness.engine.seekTo(2_000);
  await expect.poll(cuesOf().texts).toHaveLength(2);
  // Track 1 moves above the control panel once that is measured.
  await measured();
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

/** The dictionary "English", with a long article for "panic". */
export function longArticle(): FakeTranslationSource {
  const dictionary = new FakeTranslationSource({ name: "English" });
  dictionary.setArticles("panic", [article("panic", "a line\n".repeat(80))]);
  return dictionary;
}

/**
 * Clicks the middle of `text`, which is within a Cue of `track`. Vitest moves a
 * fake time on while the browser clicks, by as much as that takes.
 */
export const clickText = (text: string, track: TrackNumber = 1) =>
  userEvent.click(page.getByRole("main"), at(middleOf(text, track)));

/**
 * The dictionaries "English", "German" and "Czech", whose lookups wait; German will
 * find something for "panic", the others nothing. `type` connects them.
 */
export function heldDictionaries() {
  const [english, german, czech] = ["English", "German", "Czech"].map(
    (name) => new FakeTranslationSource({ id: name, name }),
  ) as [FakeTranslationSource, FakeTranslationSource, FakeTranslationSource];
  german.setArticles("panic", [article("panic", "die Panik")]);
  const all = [english, german, czech];
  for (const each of all) each.holdLookups();
  const type = new FakeTranslationSourceType(all);
  return { type, english, german, czech };
}
