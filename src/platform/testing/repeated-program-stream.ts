// A short clip of a program stream (.mpg, .vob) several times in one file, for what only
// a longer one shows, such as a stretch that is not converted yet when the file opens.
import { LocalFile } from "../local-file.ts";
import { delayStamp, TS_UNITS, type Repetition } from "./repeated-clip.ts";
import { oldVideoFixture } from "./video-files.ts";

/** What the last byte of a start code tells: the header of a pack, sound and a picture. */
const PACK = 0xba;
const PRIVATE_SOUND = 0xbd;
const MPEG_SOUND = 0xc0;
const PICTURE = 0xe0;

/**
 * Bytes of the header of a pack, without what fills it up. The one of MPEG-1, which
 * FFmpeg writes for .mpg, is shorter and is never filled up.
 */
const PACK_BYTES = 14;
const MPEG1_PACK_BYTES = 12;

/** Bytes before the content of any other part: the start code and the length. */
const START_BYTES = 6;

/**
 * Adds `units` to the times in a packet of MPEG-1, which starts at `at`: behind what
 * fills the packet up and behind the size of its buffer, both of which it may lack.
 */
function delayMpeg1Packet(bytes: Uint8Array, at: number, units: number): void {
  let from = at;
  while (bytes[from] === 0xff) from += 1;
  if (bytes[from]! >> 6 === 1) from += 2;
  // 2 for the time of showing alone, 3 for the time of decoding behind it.
  const stamps = bytes[from]! >> 4;
  if (stamps === 2 || stamps === 3) delayStamp(bytes, from, units);
  if (stamps === 3) delayStamp(bytes, from + 5, units);
}

/** As `delayMpeg1Packet`, of a packet of MPEG-2, whose header tells what it has. */
function delayMpeg2Packet(bytes: Uint8Array, at: number, units: number): void {
  const stamps = bytes[at + 1]! >> 6;
  if (stamps >= 2) delayStamp(bytes, at + 3, units);
  if (stamps === 3) delayStamp(bytes, at + 8, units);
}

/**
 * Adds `units` to every time of the sound and of the picture in a program stream. The
 * clock of the packs stays, as FFmpeg does not read it.
 */
function delayProgram(bytes: Uint8Array, units: number): void {
  let at = 0;
  let delayPacket = delayMpeg2Packet;
  while (at + START_BYTES < bytes.length) {
    const kind = bytes[at + 3]!;
    if (kind === PACK) {
      const isMpeg1 = bytes[at + 4]! >> 4 === 2;
      delayPacket = isMpeg1 ? delayMpeg1Packet : delayMpeg2Packet;
      at += isMpeg1 ? MPEG1_PACK_BYTES : PACK_BYTES + (bytes[at + 13]! & 7);
      continue;
    }
    if ([PRIVATE_SOUND, MPEG_SOUND, PICTURE].includes(kind)) {
      delayPacket(bytes, at + START_BYTES, units);
    }
    at += START_BYTES + bytes[at + 4]! * 256 + bytes[at + 5]!;
  }
}

/** A program stream of the old clips, repeated. */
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
