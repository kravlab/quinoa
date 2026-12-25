import type { ImportTools } from "../dictionaries/dictionary-importer.ts";
import { FakeTextDecoding } from "./fake-text-decoding.ts";
import { fakeUnpackGzip } from "./fake-unpack-gzip.ts";

/**
 * What a dictionary importer needs from outside, made of the fakes: a signal
 * that never fires and no listener for the progress, unless `tools` has others.
 */
export function importTools(tools: Partial<ImportTools> = {}): ImportTools {
  return {
    unpackGzip: fakeUnpackGzip,
    decodeUtf8: (bytes) => new FakeTextDecoding().decode(bytes, "utf-8"),
    signal: new AbortController().signal,
    onRead: () => {},
    onName: () => {},
    ...tools,
  };
}
