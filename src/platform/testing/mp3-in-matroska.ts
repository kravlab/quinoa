// Pictures with pieces of the MP3 sound of the clock clip at chosen times: an AVI has no
// times, and so neither a hole in its sound nor one that starts late.
import { LocalFile } from "../local-file.ts";
import { clockSound, SOUND_SECONDS } from "./repeated-avi.ts";
import {
  CLUSTER,
  CLUSTER_TIME,
  DURATION,
  element,
  elementsIn,
  INFO,
  repeatedMatroska,
  TRACKS,
  type Element,
} from "./repeated-clip.ts";

/** A piece of the clock's sound: its seconds there, and where it starts in the file. */
export interface SoundPiece {
  readonly from: number;
  readonly to: number;
  readonly at: number;
}

/** The pictures last for so many seconds. */
export const PICTURE_SECONDS = 4;

/** More names of Matroska. */
const TRACK = 0xae;
const KIND = 0x83;
const PICTURE = 1;
const BLOCK = 0xa3;
/** What a block of the track of the picture begins with. */
const FIRST_TRACK = 0x81;
const KEYFRAME = 0x80;

const text = (value: string) => new TextEncoder().encode(value);

/** `value` as Matroska has a fraction. */
function fraction(value: number): Uint8Array {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, value);
  return bytes;
}

/** The track of an MP3 sound of 48 kHz in mono. */
const SOUND_TRACK = element(
  [TRACK],
  element([0xd7], Uint8Array.of(2)),
  element([0x73, 0xc5], Uint8Array.of(2)),
  element([KIND], Uint8Array.of(2)),
  element([0x86], text("A_MPEG/L3")),
  element(
    [0xe1],
    element([0x9f], Uint8Array.of(1)),
    element([0xb5], fraction(48_000)),
  ),
);

/** The first of `elements` with this name. */
const one = (elements: readonly Element[], name: number) =>
  elements.find(({ id }) => id === name)!;

/** Builds the file; `pieces` are in the order of their times. */
export async function mp3InMatroska(
  pieces: readonly SoundPiece[],
  picture = "mpeg4-pcm-s24le.mkv",
): Promise<LocalFile> {
  const { file } = await repeatedMatroska(picture, {
    times: 2,
    every: PICTURE_SECONDS / 2,
  });
  const [head, segment] = elementsIn(new Uint8Array(await file.arrayBuffer()));
  const parts = elementsIn(segment!.content);
  const frames = await clockSound();
  const sounds = pieces.flatMap(({ from, to, at }) =>
    frames
      .slice(Math.round(from / SOUND_SECONDS), Math.round(to / SOUND_SECONDS))
      .map((data, index) => ({
        data,
        ms: Math.round((at + index * SOUND_SECONDS) * 1000),
      })),
  );
  const clusters = parts
    .filter(({ id }) => id === CLUSTER)
    .map(({ content }) => {
      const inside = elementsIn(content);
      const told = one(inside, CLUSTER_TIME).content;
      return { inside, ms: told.reduce((sum, byte) => sum * 256 + byte, 0) };
    });
  const withSound = clusters.map(({ inside, ms }, index) => {
    const next = clusters[index + 1]?.ms ?? Infinity;
    const pictures = inside.filter(
      ({ id, content }) =>
        id === CLUSTER_TIME || (id === BLOCK && content[0] === FIRST_TRACK),
    );
    const blocks = sounds
      .filter((sound) => sound.ms >= ms && sound.ms < next)
      .map((sound) => {
        const start = Uint8Array.of(0x82, 0, 0, KEYFRAME);
        new DataView(start.buffer).setInt16(1, sound.ms - ms);
        return element([BLOCK], start, sound.data);
      });
    return element(
      [0x1f, 0x43, 0xb6, 0x75],
      ...pictures.map(({ all }) => all),
      ...blocks,
    );
  });
  const pictureTrack = elementsIn(one(parts, TRACKS).content).find(
    ({ id, content }) =>
      id === TRACK && one(elementsIn(content), KIND).content[0] === PICTURE,
  )!;
  const info = elementsIn(one(parts, INFO).content).map(({ id, all }) =>
    id === DURATION
      ? element([0x44, 0x89], fraction(PICTURE_SECONDS * 1000))
      : all,
  );
  const all = element(
    [0x18, 0x53, 0x80, 0x67],
    // Without what was told of them before: a wrong checksum ends the reading.
    element([0x15, 0x49, 0xa9, 0x66], ...info.slice(1)),
    element([0x16, 0x54, 0xae, 0x6b], pictureTrack.all, SOUND_TRACK),
    ...withSound,
  );
  return new LocalFile(
    new File([new Uint8Array(head!.all), new Uint8Array(all)], "mp3.mkv"),
  );
}
