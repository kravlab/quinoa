// Dictionaries that have the Word "panic" of the video of `withWords`, for the tests
// about looking it up, also while another tab changes the Dictionary list.
import type { PickedFile } from "../file-access.ts";
import { read } from "../observable.ts";
import type { AppHarness } from "./app-harness.ts";
import { lookUp, tabsOf } from "./clicked-word.ts";
import { inTwoTabs } from "./open-tabs.ts";
import { dictionaryFiles } from "./picked-dictionaries.ts";
import { idxRecord } from "./stardict-files.ts";

/**
 * The files of a dictionary that names itself `bookname` and has only "panic", with
 * the article `body`; `body` is a binary literal.
 */
export const withPanic = (bookname: string, body = "Angst"): PickedFile[] =>
  dictionaryFiles(bookname, {
    ifo: { bookname },
    idx: idxRecord("panic", 0, body.length),
    dict: body,
  });

/**
 * `inTwoTabs` with dictionaries of `withPanic`, where the second tab has looked the
 * Word `text` up: they all have "panic", and none has "Don't".
 */
export async function inTwoTabsWithPopUp(
  text: "panic" | "Don't",
  ...names: string[]
) {
  const { first, second } = await inTwoTabs();
  for (const name of names) await first.importDictionaries(...withPanic(name));
  await lookUp(second, text);
  const ids = first.dictionaries.map(({ id }) => id);
  return { first, second, ids };
}

/** The Tabs of the open pop-up in order: the name of each and how its lookup stands. */
export const shownTabs = (tab: AppHarness) =>
  tabsOf(tab).map(({ name, lookup }) => `${name} ${read(lookup).kind}`);
