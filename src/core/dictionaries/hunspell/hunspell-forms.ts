// The form source for a Hunspell pair (DICT-21, DICT-22): it knows which forms
// belong to which articles, and when they are too many (DICT-29).
import type { PickedFile } from "../../file-access.ts";
import { ImportFailure } from "../dictionary-importer.ts";
import type { HunspellPair } from "../dictionary-store.ts";
import { joined, storedChunksOf } from "../file-chunks.ts";
import type { FormSource, FormTarget, FormTools } from "../form-source.ts";
import { FormsFailure } from "../forms-failure.ts";
import { normalizeKey } from "../key-normalizer.ts";
import { openAffixes } from "./affixes.ts";
import { DamagedHunspell } from "./damage.ts";
import type { DecoderFor } from "./encoding.ts";

/** How many forms an entry gets at most; the rules make no more of them. */
const MAX_FORMS_PER_ENTRY = 500;
/** How many forms the entries may have on average. */
const MAX_AVERAGE_FORMS = 100;
/** After how many entries the average starts to matter. */
const ENTRIES_BEFORE_AVERAGE = 1000;

/**
 * After how many steps of the expander searches and a cancellation get their turn.
 * A step that writes its form takes some 20 microseconds, so that a stretch takes
 * some 40 milliseconds at most; most steps make no form and take far less.
 */
const STEPS_BETWEEN_PAUSES = 2000;

/**
 * How many bytes one read asks for: 16 KiB, as each word in it is looked for among
 * the Headwords, which no pause interrupts when the words have no rules to try.
 */
const CHUNK_BYTES = 16 * 1024;

/** The forms that the rules of an .aff make of the words in its .dic. */
export function hunspellForms(
  pair: HunspellPair,
  decoderFor: DecoderFor,
): FormSource {
  return {
    files: [pair.aff, pair.dic],
    async add(target, tools) {
      try {
        await expand(pair, decoderFor, target, tools);
      } catch (cause) {
        if (!(cause instanceof DamagedHunspell)) throw cause;
        throw new FormsFailure("damaged", "Hunspell would refuse it.", {
          cause,
        });
      }
    },
  };
}

/**
 * Adds the forms of every entry to all articles whose Headword it is, unless they
 * become too many (DICT-29). An entry that no Headword has is not expanded, as
 * nobody could find its forms (DICT-22).
 */
async function expand(
  { aff, dic }: HunspellPair,
  decoderFor: DecoderFor,
  target: FormTarget,
  tools: FormTools,
): Promise<void> {
  const rules = await joined(contentOf(aff, tools));
  const affixes = openAffixes(rules, decoderFor);
  let expanded = 0;
  let made = 0;
  // Of all entries together: many that are each done fast take long too.
  let steps = 0;
  const words = affixes.entriesOf(contentOf(dic, tools));
  for await (const entries of words) {
    for (const entry of entries) {
      const articles = target.articlesOf(normalizeKey(entry.word).primary);
      if (articles.length === 0) continue;
      /** The forms that were added, of which there is a limited number. */
      const added = new Set<string>();
      for (const form of affixes.stepsOf(entry)) {
        steps += 1;
        if (steps % STEPS_BETWEEN_PAUSES === 0) {
          await tools.pause();
          tools.signal.throwIfAborted();
        }
        if (form === null || added.has(form)) continue;
        if (addForm(form, articles, target)) added.add(form);
        // Asking for one more would already make it.
        if (added.size === MAX_FORMS_PER_ENTRY) break;
      }
      expanded += 1;
      made += added.size;
      if (
        expanded >= ENTRIES_BEFORE_AVERAGE &&
        made > MAX_AVERAGE_FORMS * expanded
      ) {
        throw new FormsFailure(
          "too-many-forms",
          `${made} forms of ${expanded} entries.`,
        );
      }
    }
  }
}

/**
 * The content of one of the files. A dictionary can do without it, so that a file
 * which cannot be read is no ImportFailure here.
 */
async function* contentOf(
  file: PickedFile,
  tools: FormTools,
): AsyncGenerator<Uint8Array> {
  try {
    yield* storedChunksOf(file, tools, CHUNK_BYTES);
  } catch (error) {
    if (!(error instanceof ImportFailure)) throw error;
    const { cause } = error;
    throw new FormsFailure("unreadable", `${file.name} is gone.`, { cause });
  }
}

/**
 * Adds a form to the articles, and tells whether it did: not one of punctuation
 * alone, which no clicked Word leads to.
 */
function addForm(
  form: string,
  articles: readonly number[],
  target: FormTarget,
): boolean {
  const keys = normalizeKey(form);
  if (keys.primary === "") return false;
  for (const article of articles) {
    target.addTerm({ article, kind: "form", keys });
  }
  return true;
}
