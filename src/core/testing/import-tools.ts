import type { ImportTools } from "../dictionaries/dictionary-importer.ts";
import type { FormTools } from "../dictionaries/form-source.ts";
import { FakeTextDecoding } from "./fake-text-decoding.ts";
import { fakeUnpackGzip } from "./fake-unpack-gzip.ts";

/** What an importer and a form source need together. */
type Tools = ImportTools & FormTools;

/**
 * What a dictionary importer and a form source need from outside, made of the
 * fakes: a signal that never fires, no listener for the progress and pauses that
 * nobody uses, unless `tools` has others.
 */
export function importTools(tools: Partial<Tools> = {}): Tools {
  return {
    unpackGzip: fakeUnpackGzip,
    decodeUtf8: (bytes) => new FakeTextDecoding().decode(bytes, "utf-8"),
    signal: new AbortController().signal,
    onRead: () => {},
    onName: () => {},
    pause: () => Promise.resolve(),
    ...tools,
  };
}
