// Small Hunspell files written by hand, as a user would pick them, and what the
// affix expansion makes of them (QA-26).
import {
  openAffixes,
  type Affixes,
  type HunspellEntry,
} from "../dictionaries/hunspell/affixes.ts";

/** How text becomes bytes and back, which core itself has no means for. */
export interface TextCoding {
  encode(text: string): Uint8Array;
  /** Throws for a label it does not know, as TextDecoder does. */
  decoder(label: string): { decode(bytes: Uint8Array): string };
}

/** Ways to read Hunspell files, over the text coding of the test. */
export function hunspellFiles({ encode, decoder }: TextCoding) {
  /** Text as UTF-8, bytes as they are. */
  const bytesOf = (content: string | Uint8Array) =>
    typeof content === "string" ? encode(content) : content;

  /** Opens the content of an .aff. */
  const open = (aff: string | Uint8Array): Affixes =>
    openAffixes(bytesOf(aff), (label) => {
      try {
        const known = decoder(label);
        return (bytes) => known.decode(bytes);
      } catch {
        return null;
      }
    });

  /** Every entry of a .dic that comes in these chunks. */
  async function entriesOf(
    aff: string | Uint8Array,
    ...dic: readonly (string | Uint8Array)[]
  ): Promise<HunspellEntry[]> {
    const entries: HunspellEntry[] = [];
    for await (const batch of open(aff).entriesOf(chunksOf(dic))) {
      entries.push(...batch);
    }
    return entries;
  }

  /** Gives the chunks one after another. */
  async function* chunksOf(dic: readonly (string | Uint8Array)[]) {
    for (const chunk of dic) yield bytesOf(chunk);
  }

  /** The forms among the steps of an entry, each made only when it is asked for. */
  function* formsIn(affixes: Affixes, entry: HunspellEntry): Generator<string> {
    for (const form of affixes.stepsOf(entry)) if (form !== null) yield form;
  }

  /** The forms of the only entry of a .dic, which is this line. */
  async function formsOf(aff: string, line: string): Promise<string[]> {
    const [entry] = await entriesOf(aff, `1\n${line}\n`);
    return [...formsIn(open(aff), entry!)];
  }

  return { open, entriesOf, formsIn, formsOf };
}
