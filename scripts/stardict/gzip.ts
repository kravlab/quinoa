// Gzip members written by hand around node:zlib's deflate: no time and no
// operating system of the machine goes into them, so the same data always gives
// the same bytes.
import { constants, crc32, deflateRawSync } from "node:zlib";

/**
 * A member of `deflated`, which unpacks into `data`; `flags` and `extra` are the
 * header's flag byte and the fields it announces.
 */
function member(
  data: Buffer,
  deflated: Buffer,
  flags = 0,
  extra: Buffer = Buffer.alloc(0),
): Buffer {
  // Magic, deflate, flags, a zero time, no extra flags, Unix.
  const header = Buffer.from([0x1f, 0x8b, 8, flags, 0, 0, 0, 0, 0, 3]);
  const trailer = Buffer.alloc(8);
  trailer.writeUInt32LE(crc32(data), 0);
  trailer.writeUInt32LE(data.length, 4);
  return Buffer.concat([header, extra, deflated, trailer]);
}

/** `data` as plain gzip. */
export function gzip(data: Buffer): Buffer {
  return member(data, deflateRawSync(data));
}

/**
 * The bytes of a chunk of dictzip: the header names it, so it is kept far below
 * the usual one, for the small fixtures to have several chunks.
 */
const CHUNK_LENGTH = 2048;

/**
 * `data` as dictzip: gzip whose extra subfield "RA" gives the packed length of
 * each chunk, so that a reader can unpack one chunk without those before it.
 */
export function dictzip(data: Buffer): Buffer {
  const chunks: Buffer[] = [];
  for (let start = 0; start < data.length; start += CHUNK_LENGTH) {
    const chunk = data.subarray(start, start + CHUNK_LENGTH);
    // A full flush ends the chunk at a byte and forgets what came before.
    chunks.push(deflateRawSync(chunk, { finishFlush: constants.Z_FULL_FLUSH }));
  }
  // XLEN, "RA", the length of what follows, version 1, the chunk length, the
  // number of chunks and their packed lengths.
  const extra = Buffer.alloc(12 + 2 * chunks.length);
  extra.writeUInt16LE(extra.length - 2, 0);
  extra.write("RA", 2);
  [6 + 2 * chunks.length, 1, CHUNK_LENGTH, chunks.length]
    .concat(chunks.map(({ length }) => length))
    .forEach((number, index) => extra.writeUInt16LE(number, 4 + 2 * index));
  // An empty last block ends the stream, which no chunk does.
  const end = Buffer.from([3, 0]);
  return member(data, Buffer.concat([...chunks, end]), 4, extra);
}
