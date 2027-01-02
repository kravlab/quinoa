// A short clip several times in one file, for what only a longer one shows: seeks out of
// the converted stretch, holes in the sound, and timestamps that start again.
import { LocalFile } from "../local-file.ts";
import { oldVideoFixture } from "./video-files.ts";

/** How the clip is repeated. */
export interface Repetition {
  readonly times: number;
  /** Seconds that the timestamps of each copy are later than those of the one before. */
  readonly every: number;
}

/** Bytes of a packet of a transport stream, and its units of time in a second. */
const PACKET = 188;
export const TS_UNITS = 90_000;

/** Adds `units` to the 33 bits of a timestamp at `at`, spread over five bytes. */
export function delayStamp(bytes: Uint8Array, at: number, units: number): void {
  const part = (index: number) => bytes[at + index]!;
  const high = (part(0) >> 1) & 7;
  const middle = (part(1) << 7) | (part(2) >> 1);
  const low = (part(3) << 7) | (part(4) >> 1);
  const stamp = high * 2 ** 30 + middle * 2 ** 15 + low + units;
  const rest = stamp % 2 ** 30;
  bytes[at] = (part(0) & 0xf1) | (Math.floor(stamp / 2 ** 30) << 1);
  bytes[at + 1] = rest >> 22;
  bytes[at + 2] = ((rest >> 14) & 0xfe) | 1;
  bytes[at + 3] = (rest >> 7) & 0xff;
  bytes[at + 4] = ((rest << 1) & 0xfe) | 1;
}

/** Adds `units` to every time in a packet of a transport stream. */
function delayPacket(packet: Uint8Array, units: number): void {
  const hasClock = (packet[3]! & 0x20) !== 0 && packet[4]! > 0;
  if (hasClock && (packet[5]! & 0x10) !== 0) {
    const view = new DataView(packet.buffer, packet.byteOffset);
    const clock = view.getUint32(6) * 2 + (packet[10]! >> 7) + units;
    view.setUint32(6, Math.floor(clock / 2));
    packet[10] = (packet[10]! & 0x7f) | ((clock % 2) << 7);
  }
  const start = (packet[3]! & 0x20) === 0 ? 4 : 5 + packet[4]!;
  const isPicturesOrSound =
    (packet[1]! & 0x40) !== 0 &&
    packet[start] === 0 &&
    packet[start + 1] === 0 &&
    packet[start + 2] === 1;
  if (!isPicturesOrSound) return;
  const stamps = packet[start + 7]! >> 6;
  if (stamps >= 2) delayStamp(packet, start + 9, units);
  if (stamps === 3) delayStamp(packet, start + 14, units);
}

/** A transport stream of the old clips, repeated. */
export async function repeatedTransportStream(
  name: string,
  { times, every }: Repetition,
): Promise<LocalFile> {
  const { file } = await oldVideoFixture(name);
  const clip = new Uint8Array(await file.arrayBuffer());
  const bytes = new Uint8Array(clip.length * times);
  /** The last number of a packet of each stream, as they are counted. */
  const counts = new Map<number, number>();
  for (let copy = 0; copy < times; copy += 1) {
    bytes.set(clip, copy * clip.length);
    for (let at = 0; at < clip.length; at += PACKET) {
      const start = copy * clip.length + at;
      const packet = bytes.subarray(start, start + PACKET);
      delayPacket(packet, Math.round(copy * every * TS_UNITS));
      const stream = ((packet[1]! & 31) << 8) | packet[2]!;
      const hasContent = (packet[3]! & 0x10) !== 0;
      const count = ((counts.get(stream) ?? 15) + (hasContent ? 1 : 0)) & 15;
      counts.set(stream, count);
      packet[3] = (packet[3]! & 0xf0) | count;
    }
  }
  return new LocalFile(new File([bytes], name, { type: file.type }));
}

/** The streams of the pictures in the clips, and of packets that mean nothing. */
const PICTURES = 0x100;
const NOTHING = 0x1fff;

/** As `repeatedTransportStream`, with the pictures only in the first copy. */
export async function repeatedSoundStream(
  name: string,
  repetition: Repetition,
): Promise<LocalFile> {
  const { file } = await repeatedTransportStream(name, repetition);
  const bytes = new Uint8Array(await file.arrayBuffer());
  for (
    let at = bytes.length / repetition.times;
    at < bytes.length;
    at += PACKET
  ) {
    const stream = ((bytes[at + 1]! & 31) << 8) | bytes[at + 2]!;
    if (stream !== PICTURES) continue;
    bytes[at + 1] = NOTHING >> 8;
    bytes[at + 2] = NOTHING & 0xff;
  }
  return new LocalFile(new File([bytes], name, { type: file.type }));
}

/** The names of the elements of Matroska that matter here. */
const SEGMENT = 0x18538067;
export const INFO = 0x1549a966;
export const DURATION = 0x4489;
export const TRACKS = 0x1654ae6b;
export const CLUSTER = 0x1f43b675;
export const CLUSTER_TIME = 0xe7;

/** An element of Matroska. */
export interface Element {
  readonly id: number;
  readonly all: Uint8Array;
  readonly content: Uint8Array;
}

/** The elements that `bytes` are made of. */
export function elementsIn(bytes: Uint8Array): Element[] {
  const elements: Element[] = [];
  let at = 0;
  /** The next number. The first bit of its first byte that is 1 tells its length. */
  const next = (isIdentifier: boolean) => {
    const length = Math.clz32(bytes[at]!) - 23;
    const first = bytes[at]!;
    const rest = bytes.subarray(at + 1, at + length);
    at += length;
    return rest.reduce(
      (sum, byte) => sum * 256 + byte,
      isIdentifier ? first : first - 2 ** (8 - length),
    );
  };
  while (at < bytes.length) {
    const start = at;
    const id = next(true);
    const size = next(false);
    const from = at;
    at += size;
    const all = bytes.subarray(start, at);
    elements.push({ id, all, content: bytes.subarray(from, at) });
  }
  return elements;
}

/** An element with this content, and with a length of 4 bytes. */
export function element(
  id: readonly number[],
  ...content: Uint8Array[]
): Uint8Array {
  const length = content.reduce((sum, { length }) => sum + length, 0);
  const all = new Uint8Array(id.length + 4 + length);
  all.set(id);
  new DataView(all.buffer).setUint32(id.length, 0x10000000 + length);
  let at = id.length + 4;
  for (const part of content) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/** A Matroska file of the old clips, repeated, and without an index. */
export async function repeatedMatroska(
  name: string,
  { times, every }: Repetition,
): Promise<LocalFile> {
  const { file } = await oldVideoFixture(name);
  const [head, segment] = elementsIn(new Uint8Array(await file.arrayBuffer()));
  const parts = elementsIn(segment!.content);
  const info = parts.find(({ id }) => id === INFO)!;
  const { content } = elementsIn(info.content).find(
    ({ id }) => id === DURATION,
  )!;
  // In ms, as all times of these files.
  const duration = new DataView(content.buffer, content.byteOffset);
  const added = (times - 1) * every * 1000;
  duration.setFloat64(0, duration.getFloat64(0) + added);
  const clusters = Array.from({ length: times }, (_, copy) =>
    parts
      .filter(({ id }) => id === CLUSTER)
      .map((cluster) => {
        const inside = elementsIn(cluster.content);
        const told = inside.find(({ id }) => id === CLUSTER_TIME)!.content;
        const time = told.reduce((sum, byte) => sum * 256 + byte, 0);
        const moved = new Uint8Array(4);
        new DataView(moved.buffer).setUint32(0, time + copy * every * 1000);
        return element(
          [0x1f, 0x43, 0xb6, 0x75],
          element([CLUSTER_TIME], moved),
          ...inside.flatMap(({ id, all }) => (id === CLUSTER_TIME ? [] : all)),
        );
      }),
  );
  if (segment!.id !== SEGMENT) throw new Error("This is no Matroska file.");
  const tracks = parts.find(({ id }) => id === TRACKS)!;
  const all = element(
    [0x18, 0x53, 0x80, 0x67],
    ...[info.all, tracks.all, ...clusters.flat()],
  );
  const bytes = [new Uint8Array(head!.all), new Uint8Array(all)];
  return new LocalFile(new File(bytes, name, { type: file.type }));
}
