// How the content of a picked file of a dictionary comes in when it can be packed.
import type { PickedFile } from "../../file-access.ts";
import { storedChunksOf } from "../file-chunks.ts";
import { ImportFailure, type ImportTools } from "../dictionary-importer.ts";
import { DamagedGzip } from "../gzip.ts";

/**
 * The content of a file in chunks, unpacked if the extension says it is packed;
 * dictzip is gzip too.
 */
export async function* chunksOf(
  file: PickedFile,
  tools: ImportTools,
): AsyncGenerator<Uint8Array> {
  const stored = storedChunksOf(file, tools);
  if (!/\.[dg]z$/i.test(file.name)) {
    yield* stored;
    return;
  }
  try {
    for await (const chunk of tools.unpackGzip(stored)) {
      // One packed chunk can unpack into very many.
      tools.signal.throwIfAborted();
      yield chunk;
    }
  } catch (cause) {
    if (!(cause instanceof DamagedGzip)) throw cause;
    throw new ImportFailure("damaged", `${file.name} does not unpack.`, {
      cause,
    });
  }
}
