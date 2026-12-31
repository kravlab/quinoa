// How the `<video>` engine opens a video while it reads the header for the Audio
// tracks (ADR 0004).
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { read } from "../core/observable.ts";
import { LocalFile } from "./local-file.ts";
import { heardTone } from "./testing/heard-tone.ts";
import { damagedVideo, videoFixture } from "./testing/video-files.ts";
import { never, startEngine } from "./testing/video-harness.ts";

/** Holds up every read of `file` until the returned function is called. */
function holdReads(file: LocalFile): () => void {
  let letGo!: () => void;
  const held = new Promise<void>((resolve) => (letGo = resolve));
  const reading = file.read.bind(file);
  vi.spyOn(file, "read").mockImplementation(async (offset, length) => {
    await held;
    return reading(offset, length);
  });
  onTestFinished(letGo);
  return letGo;
}

/** Resolves with the next `type` event of `video`. */
const nextEvent = (video: HTMLVideoElement, type: string) =>
  new Promise((resolve) =>
    video.addEventListener(type, resolve, { once: true }),
  );

/**
 * two-audio.mkv with a codec id that nobody knows, of the same length, in its
 * first Audio track.
 */
async function unknownCodecFirst(): Promise<LocalFile> {
  const { file } = await videoFixture("two-audio.mkv");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const id = new TextDecoder("latin1").decode(bytes).indexOf("A_AAC");
  bytes.set(new TextEncoder().encode("A_XYZ"), id);
  return new LocalFile(new File([bytes], file.name, { type: file.type }));
}

describe("opening a video for its Audio tracks in VideoElementEngine", () => {
  it("tells of them what the header says", async () => {
    const { engine } = startEngine();

    await engine.open(await videoFixture("two-audio.mkv"), never());

    const aac = { codec: "AAC", channels: 1, playable: true };
    expect(engine.audioTracks()).toEqual([
      { number: 1, language: "ru", name: "Dub", isDefault: false, ...aac },
      { number: 2, language: "en", name: null, isDefault: true, ...aac },
    ]);
    expect(read(engine.currentAudioTrack)).toBe(1);
  });

  // The browser is never asked about such a codec, so it may be the one heard.
  it("counts none as heard until a switch when a codec that no type names stands first", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);

    await engine.open(await unknownCodecFirst(), never());

    expect(engine.audioTracks()).toMatchObject([
      { codec: "A_XYZ", playable: false },
      { codec: "AAC", playable: true },
    ]);
    expect(read(engine.currentAudioTrack)).toBeNull();

    await engine.switchAudioTrack(2);
    await engine.play();

    expect(read(engine.currentAudioTrack)).toBe(2);
    expect(await heardTone(container.querySelector("video")!)).toBe(1760);
  });

  it("opens a video whose header cannot be read, without a list", async () => {
    const { engine } = startEngine();
    const file = await videoFixture("two-audio.mp4");
    vi.spyOn(file, "read").mockRejectedValue(new Error("a bad sector"));

    await engine.open(file, never());

    expect(read(engine.playback).durationMs).toBeGreaterThan(3000);
    expect(engine.audioTracks()).toEqual([]);
    expect(read(engine.currentAudioTrack)).toBeNull();
  });

  it("gives up while the header is read, and lets go of the file", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    const video = container.querySelector("video")!;
    const file = await videoFixture("two-audio.mp4");
    holdReads(file);
    const controller = new AbortController();
    const reason = { because: "another file" };

    const opening = engine.open(file, controller.signal);
    await nextEvent(video, "loadeddata");
    controller.abort(reason);

    await expect(opening).rejects.toBe(reason);
    expect(video.src).toBe("");
  });

  it("gives up while the header is read when it is closed", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    const loaded = nextEvent(container.querySelector("video")!, "loadeddata");
    const file = await videoFixture("two-audio.mp4");
    holdReads(file);

    const opening = engine.open(file, never());
    await loaded;
    engine.close();

    await expect(opening).rejects.toMatchObject({ name: "AbortError" });
  });

  it("reports nothing of a video whose header is still read", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    const video = container.querySelector("video")!;
    const file = await videoFixture("two-audio.mp4");
    const letGo = holdReads(file);
    const before = read(engine.playback);

    const opening = engine.open(file, never());
    await nextEvent(video, "loadeddata");
    // The element tells of a new speed, whatever it has loaded.
    engine.setSpeed(1.5);
    await nextEvent(video, "ratechange");

    expect(read(engine.playback)).toEqual(before);
    letGo();
    await opening;
    expect(read(engine.playback).durationMs).toBeGreaterThan(3000);
  });

  it("reports an error that came while the header was read", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    const failed = nextEvent(container.querySelector("video")!, "error");
    const file = await damagedVideo(0.1);
    const letGo = holdReads(file);

    const opening = engine.open(file, never());
    await failed;
    letGo();
    await opening;

    const { error, paused } = read(engine.playback);
    expect(error?.cause).toBeInstanceOf(MediaError);
    expect(paused).toBe(true);
  });
});
