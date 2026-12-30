// StarDict, the one dictionary format of the MVP (DICT-4, DICT-5).
import type { PickedFile } from "../../file-access.ts";
import type {
  DictionaryImporter,
  ImportTools,
  OpenedDictionary,
  RecognizedFiles,
} from "../dictionary-importer.ts";
import { readEntries } from "./entries.ts";
import { typedArticle } from "./fields.ts";
import { completeSetOf, recognizeSets } from "./file-sets.ts";
import { parseInfo } from "./info.ts";
import { rangesIn } from "./ranges.ts";
import { joined } from "../file-chunks.ts";
import { chunksOf } from "./reading.ts";
import { readSynonyms } from "./synonyms.ts";

/** The StarDict entry of the dictionary formats (SEAM-6). */
export const stardict: DictionaryImporter = {
  format: "stardict",

  /** Groups the files by their base names (DICT-26). */
  recognize(files: readonly PickedFile[]): RecognizedFiles {
    return recognizeSets(files);
  },

  /** Holds the .idx and the .syn in memory, never the .dict. */
  async open(
    files: readonly PickedFile[],
    tools: ImportTools,
  ): Promise<OpenedDictionary> {
    const { ifo, idx, dict, syn } = completeSetOf(files);
    const info = parseInfo(
      tools.decodeUtf8(await joined(chunksOf(ifo, tools))),
      tools,
    );
    const entries = await readEntries(idx, info, tools);
    const synonyms = await readSynonyms(syn, info, tools);
    return {
      name: info.bookname,
      metadata: info.metadata,
      async *articles() {
        for await (const ranges of rangesIn(chunksOf(dict, tools), entries)) {
          yield ranges.map(({ index, bytes }) => ({
            headword: tools.decodeUtf8(entries.headword(index)),
            synonyms: synonyms(index).map((word) => tools.decodeUtf8(word)),
            ...typedArticle(bytes, info.types),
          }));
        }
      },
    };
  },
};
