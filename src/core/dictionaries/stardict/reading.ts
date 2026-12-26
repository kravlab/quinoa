// How the content of a picked file comes in: chunk by chunk, counted.
import type { PickedFile } from "../../file-access.ts";
import { ImportFailure, type ImportTools } from "../dictionary-importer.ts";
import { DamagedGzip } from "../gzip.ts";

/**
 * How many bytes one read asks for: 1 MiB, which is little to hold and enough
 * that the reads of a large file cost no time of their own.
 */
const CHUNK_BYTES = 1024 * 1024;

/**
 * The next bytes of the file, `length` of them at most, or an ImportFailure when
 * it cannot be read.
 */
async function readChunk(
  file: PickedFile,
  offset: number,
  length: number,
  signal: AbortSignal,
): Promise<Uint8Array> {
  signal.throwIfAborted();
  try {
    return await file.read(offset, length);
  } catch (cause) {
    throw new ImportFailure("unreadable", `${file.name} is gone.`, { cause });
  } finally {
    // Thrown from here it also replaces the failure of a cancelled read.
    signal.throwIfAborted();
  }
}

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

/** The file as it is, in chunks of `chunkBytes`, of which the last can be smaller. */
export async function* storedChunksOf(
  file: PickedFile,
  { signal, onRead }: Pick<ImportTools, "signal" | "onRead">,
  chunkBytes = CHUNK_BYTES,
): AsyncGenerator<Uint8Array> {
  let offset = 0;
  let chunk: Uint8Array;
  // Once at least: a file that was gone at the pick already has the size 0. And
  // not on after nothing: a file can end before its size.
  do {
    chunk = await readChunk(file, offset, chunkBytes, signal);
    onRead(chunk.length);
    offset += chunk.length;
    yield chunk;
  } while (chunk.length > 0 && offset < file.size);
}

/**
 * The whole content of the chunks in one piece. More than `most` bytes are damage,
 * found before they fill the memory: a small file can unpack into a huge one.
 */
export async function joined(
  chunks: AsyncIterable<Uint8Array>,
  most = Infinity,
): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let length = 0;
  for await (const chunk of chunks) {
    length += chunk.length;
    if (length > most) {
      throw new ImportFailure("damaged", `It has more than ${most} bytes.`);
    }
    parts.push(chunk);
  }
  return concatenated(parts);
}

/** The parts in one piece, which is the part itself when there is only one. */
export function concatenated(parts: readonly Uint8Array[]): Uint8Array {
  if (parts.length === 1) return parts[0]!;
  const whole = new Uint8Array(
    parts.reduce((length, part) => length + part.length, 0),
  );
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}
