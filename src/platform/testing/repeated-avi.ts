// The clock clip so many times in one AVI that it is as long as a film. All copies share
// their bytes, so the file takes hardly any memory.
import { LocalFile } from "../local-file.ts";
import { oldVideoFixture } from "./video-files.ts";

/** Seconds from the start of a copy to that of the next one. */
export const AVI_EVERY = 8;

/** What the clip has of each: its sound goes on for a little after the last picture. */
const PICTURES = 200;
/** Of MP3, 1152 samples of 48 kHz each. */
export const SOUND_SECONDS = 0.024;

/** Bytes of the name and the length of a chunk, and of an entry of the index. */
const CHUNK_HEAD = 8;
const ENTRY = 16;

/** The flag of a keyframe in the index. */
const KEYFRAME = 0x10;

/** One piece of picture or sound in the clip. */
interface Piece {
  readonly name: string;
  /** With its name, its length, and the byte that makes it even. */
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly size: number;
  readonly isKey: boolean;
}

/** The view of `bytes` by which numbers are read and written. */
const viewOf = ({ buffer, byteOffset, byteLength }: Uint8Array) =>
  new DataView(buffer, byteOffset, byteLength);

/** Where `name` begins in `bytes`, from `from` on. */
function find(bytes: Uint8Array, name: string, from = 0): number {
  const at = new TextDecoder("latin1").decode(bytes).indexOf(name, from);
  if (at < 0) throw new Error(`The clip has no ${name}.`);
  return at;
}

/** A name of four letters with a number behind it. */
function chunkHead(name: string, size: number): Uint8Array<ArrayBuffer> {
  const head = new Uint8Array(CHUNK_HEAD);
  head.set(new TextEncoder().encode(name));
  viewOf(head).setUint32(4, size, true);
  return head;
}

/** The pieces of `clip` between `from` and the index at `index`. */
function piecesOf(
  clip: Uint8Array<ArrayBuffer>,
  from: number,
  index: number,
): Piece[] {
  const view = viewOf(clip);
  const pieces: Piece[] = [];
  for (let at = from; at < index;) {
    const name = new TextDecoder().decode(clip.subarray(at, at + 4));
    const size = view.getUint32(at + 4, true);
    const end = at + CHUNK_HEAD + size + (size % 2);
    const entry = index + CHUNK_HEAD + pieces.length * ENTRY;
    const isKey = (view.getUint32(entry + 4, true) & KEYFRAME) !== 0;
    pieces.push({ name, bytes: clip.slice(at, end), size, isKey });
    at = end;
  }
  return pieces;
}

/** The entries of the index for `pieces`, the first of which is at `start`. */
function indexOf(
  pieces: readonly Piece[],
  start: number,
): Uint8Array<ArrayBuffer> {
  const entries = new Uint8Array(pieces.length * ENTRY);
  let position = start;
  for (const [number, { name, bytes, size, isKey }] of pieces.entries()) {
    const entry = entries.subarray(number * ENTRY, (number + 1) * ENTRY);
    entry.set(new TextEncoder().encode(name));
    viewOf(entry).setUint32(4, isKey ? KEYFRAME : 0, true);
    viewOf(entry).setUint32(8, position, true);
    viewOf(entry).setUint32(12, size, true);
    position += bytes.length;
  }
  return entries;
}

/** The frames of MP3 in clock-xvid-mp3.avi, each of `SOUND_SECONDS`. */
export async function clockSound(): Promise<Uint8Array<ArrayBuffer>[]> {
  const { file } = await oldVideoFixture("clock-xvid-mp3.avi");
  const clip = new Uint8Array(await file.arrayBuffer());
  const movi = find(clip, "movi");
  return piecesOf(clip, movi + 4, find(clip, "idx1", movi))
    .filter(({ name }) => name === "01wb")
    .map(({ bytes, size }) => bytes.slice(CHUNK_HEAD, CHUNK_HEAD + size));
}

/**
 * clock-xvid-mp3.avi `times` times in one file, as long as its header says. Without
 * `hasIndex` it ends behind the last picture, as a file whose download was broken off.
 */
export async function repeatedClock({
  times,
  hasIndex,
}: {
  times: number;
  hasIndex: boolean;
}): Promise<LocalFile> {
  const { file } = await oldVideoFixture("clock-xvid-mp3.avi");
  const clip = new Uint8Array(await file.arrayBuffer());
  const movi = find(clip, "movi");
  const pieces = piecesOf(clip, movi + 4, find(clip, "idx1", movi));
  const sounds = pieces.filter(({ name }) => name === "01wb").length;
  /** The pieces of a copy without the last `count` ones of sound. */
  const withoutLast = (count: number) => {
    let sound = 0;
    const kept = pieces.filter(
      ({ name }) => name !== "01wb" || (sound += 1) <= sounds - count,
    );
    return { kept, blob: new Blob(kept.map(({ bytes }) => bytes)) };
  };
  const variants = new Map<number, ReturnType<typeof withoutLast>>();
  const parts: Blob[] = [];
  const index: Uint8Array<ArrayBuffer>[] = [];
  let position = 4;
  let written = 0;
  for (let copy = 1; copy <= times; copy += 1) {
    // So many that the sound stays in step with the picture.
    const due = Math.round((copy * AVI_EVERY) / SOUND_SECONDS);
    const left = sounds - (due - written);
    written = due;
    const variant = variants.get(left) ?? withoutLast(left);
    variants.set(left, variant);
    index.push(indexOf(variant.kept, position));
    parts.push(variant.blob);
    position += variant.blob.size;
  }
  const head = clip.slice(0, movi + 4);
  const view = viewOf(head);
  const entries = index.reduce((sum, { length }) => sum + length, 0);
  const tail = hasIndex ? [chunkHead("idx1", entries), ...index] : [];
  const behind = hasIndex ? CHUNK_HEAD + entries : 0;
  view.setUint32(4, movi - CHUNK_HEAD + position + behind, true);
  view.setUint32(movi - 4, position, true);
  // The number of pictures, and of pictures and pieces of sound in their streams.
  view.setUint32(find(head, "avih") + CHUNK_HEAD + 16, times * PICTURES, true);
  const first = find(head, "strh");
  view.setUint32(first + CHUNK_HEAD + 32, times * PICTURES, true);
  const second = find(head, "strh", first + 1);
  view.setUint32(second + CHUNK_HEAD + 32, written, true);
  return new LocalFile(
    new File([head, ...parts, ...tail], file.name, { type: file.type }),
  );
}
