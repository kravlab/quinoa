// The form source for a Hunspell pair (DICT-21, DICT-22): it knows which forms
// belong to which articles, and when they are too many (DICT-29).
import type { PickedFile } from "../../file-access.ts";
import { ImportFailure } from "../dictionary-importer.ts";
import type { HunspellPair } from "../dictionary-store.ts";
import type { FormSource, FormTarget, FormTools } from "../form-source.ts";
import { FormsFailure } from "../forms-failure.ts";
import { normalizeKey } from "../key-normalizer.ts";
import { joined, storedChunksOf } from "../stardict/reading.ts";
import { openAffixes, type Affixes, type HunspellEntry } from "./affixes.ts";
import { DamagedHunspell } from "./damage.ts";
import type { DecoderFor } from "./encoding.ts";

/** How many forms an entry gets at most; the rules make no more of them. */
const MAX_FORMS_PER_ENTRY = 500;
/** How many forms the entries may have on average. */
const MAX_AVERAGE_FORMS = 100;
/** After how many entries the average starts to matter. */
const ENTRIES_BEFORE_AVERAGE = 1000;

/**
 * How many bytes one read asks for: 16 KiB, as the entries in it can take long to
 * expand, and searches and a cancellation get their turn only between two reads.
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

/** Adds the forms of every entry, unless they become too many (DICT-29). */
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
  const words = affixes.entriesOf(contentOf(dic, tools));
  for await (const entries of words) {
    for (const entry of entries) {
      const forms = addForms(entry, affixes, target);
      if (forms === null) continue;
      expanded += 1;
      made += forms;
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
 * Adds the forms of an entry to every article whose Headword it is, and gives how
 * many the rules made. An entry that no Headword has is not expanded, as nobody
 * could find its forms (DICT-22): that gives null.
 */
function addForms(
  entry: HunspellEntry,
  affixes: Affixes,
  target: FormTarget,
): number | null {
  const articles = target.articlesOf(normalizeKey(entry.word).primary);
  if (articles.length === 0) return null;
  let made = 0;
  for (const form of affixes.formsOf(entry)) {
    made += 1;
    const keys = normalizeKey(form);
    // A form of punctuation alone, which no clicked Word leads to.
    if (keys.primary !== "") {
      for (const article of articles) {
        target.addTerm({ article, kind: "form", keys });
      }
    }
    // Asking for one more would already make it.
    if (made === MAX_FORMS_PER_ENTRY) break;
  }
  return made;
}
