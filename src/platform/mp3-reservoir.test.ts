// Frames of MP3 begin in the bytes of those before them. Chromium starts to decode at the
// very frame that is asked for, so that one must bring all of its own sound.
import { expect, test } from "vitest";
import { Mp3Packer } from "./worker/conversion/mp3-packer.ts";
import { Mp3Reservoir } from "./worker/conversion/mp3-reservoir.ts";

/** A kind of frames, with the numbers that the tables of the standard give. */
interface Kind {
  readonly header: readonly number[];
  readonly length: number;
  /** Bytes of the side information, and the bits in it before the first length. */
  readonly side: number;
  readonly lengthAt: number;
}

/** MPEG-1, 48 kHz, mono, 32 kbit/s. */
const SMALL: Kind = {
  header: [0xff, 0xfb, 0x14, 0xc0],
  ...{ length: 96, side: 17, lengthAt: 18 },
};
/** As `SMALL`, in stereo. */
const STEREO: Kind = {
  header: [0xff, 0xfb, 0x14, 0x00],
  ...{ length: 96, side: 32, lengthAt: 20 },
};
/** MPEG-2, 24 kHz, stereo, 64 kbit/s. */
const LOWER: Kind = {
  header: [0xff, 0xf3, 0x84, 0x00],
  ...{ length: 192, side: 17, lengthAt: 10 },
};
/** As `LOWER`, mono. */
const LOWER_MONO: Kind = {
  header: [0xff, 0xf3, 0x84, 0xc0],
  ...{ length: 192, side: 9, lengthAt: 9 },
};
/** MPEG-1, 44.1 kHz, stereo, 320 kbit/s, which no frame is longer than but by a byte. */
const LARGEST: Kind = {
  header: [0xff, 0xfb, 0xe0, 0x00],
  ...{ length: 1044, side: 32, lengthAt: 20 },
};
const LARGEST_PADDED: Kind = {
  ...LARGEST,
  ...{ header: [0xff, 0xfb, 0xe2, 0x00], length: 1045 },
};

/** Writes `value` as `count` bits at bit `at` of `bytes`, whose bits there are 0. */
function setBits(bytes: Uint8Array, at: number, count: number, value: number) {
  for (let bit = 0; bit < count; bit += 1) {
    const isSet = (value >> (count - 1 - bit)) & 1;
    bytes[(at + bit) >> 3]! |= isSet << (7 - ((at + bit) & 7));
  }
}

/** The number in `count` bits at bit `at` of `bytes`. */
function bitsAt(bytes: Uint8Array, at: number, count: number): number {
  let value = 0;
  for (let bit = at; bit < at + count; bit += 1) {
    value = value * 2 + ((bytes[bit >> 3]! >> (7 - (bit & 7))) & 1);
  }
  return value;
}

/** Every byte of main data differs from those around it. */
let counter = 0;

/**
 * A frame whose own main data begins `back` bytes before it and has `size` bytes. All of
 * the main data in it is numbered, whichever frame it belongs to.
 */
function frame(kind: Kind, back: number, size: number) {
  const bytes = new Uint8Array(kind.length);
  bytes.set(kind.header);
  const isMpeg1 = (kind.header[1]! & 0x08) !== 0;
  setBits(bytes, 32, isMpeg1 ? 9 : 8, back);
  // In as many parts as it takes. The last byte is used in part.
  let bits = size === 0 ? 0 : size * 8 - 3;
  for (let at = 32 + kind.lengthAt; bits > 0; at += isMpeg1 ? 59 : 63) {
    const part = Math.min(bits, 4000);
    setBits(bytes, at, 12, part);
    bits -= part;
  }
  for (let at = 4 + kind.side; at < bytes.length; at += 1) {
    counter = (counter % 251) + 1;
    bytes[at] = counter;
  }
  return bytes;
}

/** The side information of a frame, without where its main data begins. */
function sideOf(kind: Kind, bytes: Uint8Array): number[] {
  const side = bytes.slice(4, 4 + kind.side);
  const isMpeg1 = (kind.header[1]! & 0x08) !== 0;
  side[0] = 0;
  if (isMpeg1) side[1]! &= 0x7f;
  return [...side];
}

/**
 * What a decoder reads that starts with the frame `from` of `frames`, as the standard has
 * it: for each, its side information and its main data, null when that is not there.
 */
function decoded(kind: Kind, frames: readonly Uint8Array[], sizes: number[]) {
  const isMpeg1 = (kind.header[1]! & 0x08) !== 0;
  const stream: number[] = [];
  return frames.map((bytes, index) => {
    const start = stream.length - bitsAt(bytes, 32, isMpeg1 ? 9 : 8);
    stream.push(...bytes.subarray(4 + kind.side));
    const data = start < 0 ? null : stream.slice(start, start + sizes[index]!);
    return { side: sideOf(kind, bytes), data };
  });
}

/** What the browser gets of `packets`, frame by frame. */
function repacked(packets: readonly Uint8Array<ArrayBuffer>[]): Uint8Array[] {
  const reservoir = new Mp3Reservoir();
  const packer = new Mp3Packer();
  const frames = packets.flatMap((packet) =>
    packer.add(reservoir.next(packet)),
  );
  return [...frames, ...packer.finish()];
}

test.each([
  ["MPEG-1", SMALL, 75],
  ["MPEG-1 in stereo", STEREO, 60],
  ["MPEG-2", LOWER, 171],
  ["MPEG-2, mono", LOWER_MONO, 179],
])("gives every frame of %s its own sound", (_, kind, main) => {
  const packets = [
    frame(kind, 0, 20),
    frame(kind, main - 20, main - 20),
    frame(kind, 11, main + 11),
    frame(kind, 0, 0),
    frame(kind, 5, main),
  ];
  const sizes = [20, main - 20, main + 11, 0, main];

  const frames = repacked(packets);

  expect(decoded(kind, frames, sizes)).toEqual(decoded(kind, packets, sizes));
  // Each can be the first one.
  frames.forEach((own, index) => {
    const [alone] = decoded(kind, [own], [sizes[index]!]);
    expect(alone!.data).not.toBeNull();
  });
});

test("has the largest frames begin in the one before, if they have to", () => {
  // There is room for 1008 bytes of main data in them, and in one for 1009.
  const packets = [
    frame(LARGEST, 0, 700),
    frame(LARGEST_PADDED, 308, 1317),
    frame(LARGEST, 0, 600),
    frame(LARGEST, 408, 1008),
    frame(LARGEST, 408, 1008),
    frame(LARGEST, 408, 1416),
  ];
  const sizes = [700, 1317, 600, 1008, 1008, 1416];

  const frames = repacked(packets);

  expect(frames.every(({ length }) => length <= 1045)).toBe(true);
  expect(decoded(LARGEST, frames, sizes)).toEqual(
    decoded(LARGEST, packets, sizes),
  );
});

/** A frame of `kind` in which every frequency is missing. */
const silentOf = (kind: Kind) => [
  ...kind.header,
  ...new Uint8Array(kind.length - 4),
];

test("has silence where the sound of a frame is not there", () => {
  const packets = [
    // What they need is before the first one.
    frame(SMALL, 1, 30),
    frame(SMALL, 76, 90),
    frame(SMALL, 150, 90),
  ];

  const [one, two, three] = repacked(packets);

  expect([...one!]).toEqual(silentOf(SMALL));
  expect([...two!]).toEqual(silentOf(SMALL));
  const [, , last] = decoded(SMALL, packets, [0, 0, 90]);
  expect(decoded(SMALL, [three!], [90])).toEqual([last]);
});

test("has silence for a frame that tells of more than it brings", () => {
  expect(repacked([frame(SMALL, 0, 76)]).map((own) => [...own])).toEqual([
    silentOf(SMALL),
  ]);
});

test("has silence for the largest frame, if nothing is before it", () => {
  const reservoir = new Mp3Reservoir();
  reservoir.next(frame(LARGEST, 0, 600));
  const packer = new Mp3Packer();
  packer.add(reservoir.next(frame(LARGEST, 408, 1416)));

  const [first] = packer.finish();

  expect([...first!.subarray(4)].every((byte) => byte === 0)).toBe(true);
});

/** Whether the next frame, which begins in the one before, is heard. */
function isHeard(reservoir: Mp3Reservoir): boolean {
  const own = reservoir.next(frame(SMALL, 1, 30));
  return own.length === 4 + SMALL.side + 30;
}

test("has nothing behind a cut", () => {
  const reservoir = new Mp3Reservoir();
  reservoir.next(frame(SMALL, 0, 0));
  expect(isHeard(reservoir)).toBe(true);

  reservoir.cut();

  expect(isHeard(reservoir)).toBe(false);
});

test("has nothing behind a lost frame", () => {
  const reservoir = new Mp3Reservoir();
  reservoir.next(frame(SMALL, 0, 0));

  const behindJunk = Uint8Array.of(1, 2, 3, ...frame(SMALL, 1, 30));

  expect(reservoir.next(behindJunk)).toHaveLength(4 + SMALL.side);
  expect(reservoir.next(frame(SMALL, 0, 0).slice(0, 90))).toHaveLength(0);
  expect(isHeard(reservoir)).toBe(false);
});

test.each(["Xing", "Info"])(
  "makes a frame that is a note, %s, silent",
  (tag) => {
    const note = frame(SMALL, 0, 0);
    note.set(new TextEncoder().encode(tag), 21);

    const [silence, next] = repacked([note, frame(SMALL, 1, 30)]);

    expect([...silence!]).toEqual(silentOf(SMALL));
    expect([...next!]).toEqual(silentOf(SMALL));
  },
);

test("leaves out a checksum, which would not fit any more", () => {
  const plain = frame(SMALL, 0, 60);
  const checked = Uint8Array.of(
    ...[0xff, 0xfa, 0x14, 0xc0, 1, 2],
    ...plain.subarray(4, 94),
  );

  expect(repacked([checked])).toEqual(repacked([plain]));
});

test("takes several frames in a packet", () => {
  const packets = [frame(SMALL, 0, 70), frame(SMALL, 5, 80)];
  const both = Uint8Array.of(...packets[0]!, ...packets[1]!);

  expect(repacked([both])).toEqual(repacked(packets));
});
