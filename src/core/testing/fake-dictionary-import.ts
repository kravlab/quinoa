import { dictionaryFormat } from "../dictionaries/dictionary-formats.ts";
import type {
  ImportJob,
  ImportOptions,
} from "../dictionaries/dictionary-store.ts";
import type { FormsFailure } from "../dictionaries/forms-failure.ts";
import { hunspellForms } from "../dictionaries/hunspell/hunspell-forms.ts";
import { importDictionary } from "../dictionaries/import-dictionary.ts";
import { FakeDictionaryFile } from "./fake-dictionary-file.ts";
import { fakeDecoderFor } from "./fake-text-decoding.ts";
import { importTools } from "./import-tools.ts";

/**
 * Imports with the real importers into a file in memory and the fakes of what
 * they need; gives the file, and why it has no forms if that failed.
 */
export async function fakeImport(
  { format, files, hunspell }: ImportJob,
  { signal, onProgress }: ImportOptions,
  isFull: () => boolean,
): Promise<{
  readonly target: FakeDictionaryFile;
  readonly formsFailure: FormsFailure | null;
}> {
  const target = new FakeDictionaryFile(isFull);
  const formsFailure = await importDictionary({
    format: dictionaryFormat(format),
    files,
    tools: importTools({ signal }),
    target,
    forms: hunspell && hunspellForms(hunspell, fakeDecoderFor),
    onProgress,
  });
  return { target, formsFailure };
}
