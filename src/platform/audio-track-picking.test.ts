// How Chrome picks the Audio track it plays (ADR 0004). No standard promises it, so
// that this has to fail when a new version picks another way.
import { describe, expect, it, onTestFinished } from "vitest";
import {
  readAudioHeader,
  type AudioHeader,
  type Replacement,
} from "../core/audio/audio-header.ts";
import { changed } from "../core/testing/changed-copy.ts";
import { LocalFile } from "./local-file.ts";
import { heardTone, type Tone } from "./testing/heard-tone.ts";
import { twoAudioMp4, videoFixture } from "./testing/video-files.ts";

/** The tone of each Audio track of the fixtures, by its number. */
const TONES: Record<number, Tone> = { 1: 440, 2: 1760 };

/** The tone of `file` in an element of its own. */
async function toneOf({ file }: LocalFile): Promise<Tone | null> {
  const video = document.createElement("video");
  // Chrome lets a page play sound only after a user gesture, and a test has none.
  video.muted = true;
  video.src = URL.createObjectURL(file);
  onTestFinished(() => {
    URL.revokeObjectURL(video.src);
    video.removeAttribute("src");
    video.load();
  });
  await video.play();
  return heardTone(video);
}

/** The header of `file`, and which of its Audio tracks Chrome can decode. */
async function headerOf(file: LocalFile) {
  const header = (await readAudioHeader(file)) as AudioHeader;
  const video = document.createElement("video");
  const playable = new Set(
    header.tracks
      .filter(({ mimeType }) => mimeType && video.canPlayType(mimeType))
      .map(({ number }) => number),
  );
  return { header, playable };
}

/** `file` with these bytes of its header replaced. */
async function copyOf(
  { file }: LocalFile,
  replacements: readonly Replacement[],
): Promise<LocalFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const copy = new Uint8Array(changed(bytes, replacements));
  return new LocalFile(new File([copy], file.name, { type: file.type }));
}

/** The bytes as a text in which each of them is one character. */
const latin1 = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

describe("the Audio track that Chrome plays", () => {
  it.each<[string, number]>([
    ["two-audio.mp4", 2],
    ["two-audio.mkv", 1],
    ["two-audio.webm", 1],
    ["ac3-audio.mkv", 2],
  ])("is in the untouched %s the one that is told", async (name, number) => {
    const file = await videoFixture(name);
    const { header, playable } = await headerOf(file);

    expect(header.heardFirst(playable)).toBe(number);
    expect(await toneOf(file)).toBe(TONES[number]);
  });

  it.each<[string, number]>([
    ["two-audio.mp4", 1],
    ["two-audio.mp4", 2],
    ["two-audio.mkv", 1],
    ["two-audio.mkv", 2],
    ["two-audio.webm", 1],
    ["two-audio.webm", 2],
    ["ac3-audio.mkv", 2],
  ])("is in a copy of %s the chosen one, %i", async (name, number) => {
    const file = await videoFixture(name);
    const { header } = await headerOf(file);

    const copy = await copyOf(file, header.replacementsFor(number));

    expect(await toneOf(copy)).toBe(TONES[number]);
  });

  it("is the first one in an MP4 where all are enabled", async () => {
    const file = await twoAudioMp4({ enabled: true });
    const { header, playable } = await headerOf(file);

    expect(header.tracks).toMatchObject([
      { isDefault: true },
      { isDefault: true },
    ]);
    expect(header.heardFirst(playable)).toBe(1);
    expect(await toneOf(file)).toBe(TONES[1]);
  });

  it("is none in an MP4 where none is enabled", async () => {
    const file = await twoAudioMp4({ enabled: false });
    const { header, playable } = await headerOf(file);

    expect(header.tracks).toMatchObject([
      { isDefault: false },
      { isDefault: false },
    ]);
    expect(header.heardFirst(playable)).toBeNull();
    expect(await toneOf(file)).toBeNull();
  });

  // A disabled one that can be decoded does not take its place.
  it("is none in an MP4 whose only enabled one cannot be decoded", async () => {
    const { file } = await videoFixture("two-audio.mp4");
    const bytes = new Uint8Array(await file.arrayBuffer());
    // The esds box of the second one, which is the enabled one, says AAC (0x40)
    // for an audio stream (0x15). This makes it say AC-3.
    const codec = latin1(bytes).indexOf(
      "\x40\x15",
      latin1(bytes).lastIndexOf("esds"),
    );
    bytes[codec] = 0xa5;

    const copy = new LocalFile(new File([bytes], file.name));

    const { header, playable } = await headerOf(copy);
    expect([...playable]).toEqual([1]);
    expect(header.heardFirst(playable)).toBeNull();
    expect(await toneOf(copy)).toBeNull();
  });
});
