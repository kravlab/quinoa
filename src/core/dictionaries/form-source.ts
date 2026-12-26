// The seam of the form-generation step (DICT-21): inflected forms can come from
// anywhere, and the writer does not know from where (SEAM-7).
import type { PickedFile } from "../file-access.ts";
import type { DictionaryFile } from "./dictionary-file.ts";
import type { ImportTools } from "./dictionary-importer.ts";

/** What a form source sees of the dictionary it adds forms to. */
export type FormTarget = Pick<DictionaryFile, "articlesOf" | "addTerm">;

/** What a form source needs to read its files. */
export type FormTools = Pick<ImportTools, "signal" | "onRead">;

/** Where the inflected forms of one dictionary come from. */
export interface FormSource {
  /** What it reads, whose sizes count into the progress of the import. */
  readonly files: readonly PickedFile[];
  /**
   * Adds terms of the kind "form" to the articles. Called once, after the last
   * article. Rejects with FormsFailure when the dictionary has to do without
   * forms, also when it has added some by then; any other error fails the import.
   */
  add(target: FormTarget, tools: FormTools): Promise<void>;
}
