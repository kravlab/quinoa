// A short clip of a DVD several times in one file: what is far behind its start is surely
// not converted yet when the file has opened.
import { LocalFile } from "../local-file.ts";
import { delayStamp, TS_UNITS, type Repetition } from "./repeated-clip.ts";
import { oldVideoFixture } from "./video-files.ts";

/** What the last byte of a start code tells: the header of a pack, sound and a picture. */
const PACK = 0xba;
const SOUND = 0xbd;
const PICTURE = 0xe0;

/** Bytes of the header of a pack, without what fills it up. */
const PACK_BYTES = 14;

/** Bytes before the content of any other part: the start code and the length. */
const START_BYTES = 6;

/**
 * Adds `units` to every time of the sound and of the picture in a program stream. The
 * clock of the packs stays, as FFmpeg does not read it.
 */
function delayProgram(bytes: Uint8Array, units: number): void {
  let at = 0;
  while (at + START_BYTES < bytes.length) {
    const kind = bytes[at + 3]!;
    if (kind === PACK) {
      at += PACK_BYTES + (bytes[at + 13]! & 7);
      continue;
    }
    if (kind === SOUND || kind === PICTURE) {
      const stamps = bytes[at + 7]! >> 6;
      if (stamps >= 2) delayStamp(bytes, at + 9, units);
      if (stamps === 3) delayStamp(bytes, at + 14, units);
    }
    at += START_BYTES + bytes[at + 4]! * 256 + bytes[at + 5]!;
  }
}

/** A VOB file of the old clips, repeated. */
export async function repeatedProgramStream(
  name: string,
  { times, every }: Repetition,
): Promise<LocalFile> {
  const { file } = await oldVideoFixture(name);
  const clip = new Uint8Array(await file.arrayBuffer());
  const copies = Array.from({ length: times }, (_, copy) => {
    const bytes = clip.slice();
    delayProgram(bytes, Math.round(copy * every * TS_UNITS));
    return bytes;
  });
  return new LocalFile(new File(copies, name, { type: file.type }));
}
