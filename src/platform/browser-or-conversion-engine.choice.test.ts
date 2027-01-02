// Which files the engine of the app leaves to the browser, which it converts, and what
// it tells when the device lacks the decoder (ADR 0005, D2, D9, D27).
import { describe, expect, it } from "vitest";
import type { DecoderState } from "../core/conversion-decoder.ts";
import { createValue, read } from "../core/observable.ts";
import {
  VideoOpenError,
  type PictureSize,
  type PlayerEngine,
} from "../core/player-engine.ts";
import { FakeConversionDecoder } from "../core/testing/fake-conversion-decoder.ts";
import { box, mp4WithTracks, trak, zeros } from "../core/testing/mp4-file.ts";
import { LocalFile } from "./local-file.ts";
import { runningWorkers } from "./testing/running-workers.ts";
import {
  oldFixtureNames,
  oldVideoFixture,
  soundOnlyVideo,
  unknownSoundVideo,
  videoFixture,
} from "./testing/video-files.ts";
import { never, startEngineWith } from "./testing/video-harness.ts";

/** The engine on a device that stands like this with the decoder. */
const startIn = (state: DecoderState) =>
  startEngineWith(new FakeConversionDecoder({ state }));

/** How opening `file` ends: with the size of its picture, or with why not. */
async function outcomeOf(
  engine: PlayerEngine,
  file: LocalFile,
): Promise<PictureSize | string | null> {
  try {
    await engine.open(file, never());
  } catch (cause) {
    expect(cause).toBeInstanceOf(VideoOpenError);
    return (cause as VideoOpenError).reason;
  }
  return read(engine.playback).pictureSize;
}

/** A file of this name with a text in it. */
const textNamed = (name: string) =>
  new LocalFile(new File(["A film from long ago. ".repeat(200)], name));

/** The size of the picture of most clips. */
const SIZE = { width: 160, height: 90 };

/** The old clip whose picture Chrome shows, without the sound. */
const SILENT = "h264-ac3.mkv";

describe("an old file without the decoder", () => {
  it.each(oldFixtureNames.filter((name) => name !== SILENT))(
    "needs the decoder: %s",
    async (name) => {
      const { engine } = startIn("absent");

      const outcome = await outcomeOf(engine, await oldVideoFixture(name));

      expect(outcome).toBe("needs-decoder");
    },
  );

  it("needs the decoder while that is downloading", async () => {
    const { engine } = startIn("downloading");

    const outcome = await outcomeOf(
      engine,
      await oldVideoFixture("h263-aac.3gp"),
    );

    expect(outcome).toBe("needs-decoder");
  });

  // What the browser says reaches the log and the user, as before Conversion.
  it("is refused as the browser does on a device that cannot convert", async () => {
    const { engine } = startIn("unavailable");

    const opening = engine.open(
      await oldVideoFixture("clock-xvid-mp3.avi"),
      never(),
    );

    const error = await opening.catch((cause: Error) => cause);
    expect(error).toMatchObject({ reason: "unsupported" });
    expect(error?.cause).toBeInstanceOf(MediaError);
  });

  it.each(["absent", "downloading", "unavailable"] as const)(
    "plays without the sound that only the decoder has: %s",
    async (state) => {
      const { engine } = startIn(state);

      const outcome = await outcomeOf(engine, await oldVideoFixture(SILENT));

      expect(outcome).toEqual(SIZE);
      expect(engine.audioTracks()).toMatchObject([
        { codec: "AC-3", playable: false },
      ]);
      expect(read(engine.currentAudioTrack)).toBeNull();
    },
  );
});

describe("a file that the decoder is of no use for", () => {
  it.each(["absent", "present"] as const)(
    "is unsupported when it is a text: %s",
    async (state) => {
      const { engine } = startIn(state);

      const outcome = await outcomeOf(engine, textNamed("film.avi"));

      expect(outcome).toBe("unsupported");
    },
  );

  it.each(["absent", "present"] as const)(
    "is unsupported when it has only sound: %s",
    async (state) => {
      const { engine } = startIn(state);

      const outcome = await outcomeOf(engine, await soundOnlyVideo());

      expect(outcome).toBe("unsupported");
    },
  );

  // The decoder has no HEVC, which Conversion would only repackage (D27). The
  // refusal is the browser's own, so Conversion has not been asked.
  it.each(["absent", "downloading", "present"] as const)(
    "is refused as the browser does when nothing decodes its picture: %s",
    async (state) => {
      const { engine } = startIn(state);

      const opening = engine.open(await videoFixture("hevc.mp4"), never());

      const error = await opening.catch((cause: Error) => cause);
      expect(error).toMatchObject({ reason: "unsupported" });
      expect(error?.cause).toBeInstanceOf(MediaError);
      await expect.poll(runningWorkers).toEqual([]);
    },
  );

  // There is no clip of them, so one of WMV 2 says that it is one (ADR 0005).
  it.each(["WMV3", "WVC1"])(
    "is unsupported when its header names %s",
    async (fourCc) => {
      const { engine } = startIn("absent");
      const { file } = await oldVideoFixture("wmv2-wmav2.asf");
      const bytes = new Uint8Array(await file.arrayBuffer());
      // Only the places are taken from the text, one character for each byte.
      const text = new TextDecoder("latin1").decode(bytes);
      for (const { index } of text.matchAll(/WMV2/g)) {
        bytes.set(new TextEncoder().encode(fourCc), index);
      }

      const outcome = await outcomeOf(
        engine,
        new LocalFile(new File([bytes], file.name)),
      );

      expect(outcome).toBe("unsupported");
    },
  );

  /**
   * A header that the browser refuses, with pictures of these sample descriptions
   * and nothing else in them.
   */
  const headerWith = (...types: string[]) => {
    const pictures = types.map((type) =>
      trak({ handler: "vide", entries: [box(type, zeros(78))] }),
    );
    return new LocalFile(
      new File([mp4WithTracks(...pictures).slice()], "film.mp4"),
    );
  };

  // The browser says yes to what is asked of it, so Conversion may repackage it.
  it.each(["avc1", "vp08", "vp09", "av01"])(
    "needs the decoder when the browser decodes its picture: %s",
    async (type) => {
      const { engine } = startIn("absent");

      const outcome = await outcomeOf(engine, headerWith(type));

      expect(outcome).toBe("needs-decoder");
    },
  );

  // HEVC beside a picture of a codec that is not known.
  it("needs the decoder while one of its pictures may be shown", async () => {
    const { engine } = startIn("absent");

    const outcome = await outcomeOf(engine, headerWith("hvc1", "xyz1"));

    expect(outcome).toBe("needs-decoder");
  });
});

describe("a file while the device looks for the decoder", () => {
  /** An engine that is opening an old clip, and what it still has to learn. */
  async function startChecking() {
    const state = createValue<DecoderState>("checking");
    const { engine } = startEngineWith({
      state,
      download: () => Promise.reject(new Error("Nobody asked for it.")),
      remove: () => Promise.reject(new Error("Nobody asked for it.")),
    });
    let isSettled = false;
    const outcome = outcomeOf(
      engine,
      await oldVideoFixture("clock-xvid-mp3.avi"),
    ).finally(() => (isSettled = true));
    // Longer than the browser takes to refuse the clip.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(isSettled).toBe(false);
    return { state, outcome };
  }

  it("is converted once the decoder is found", async () => {
    const { state, outcome } = await startChecking();

    state.set("present");

    expect(await outcome).toEqual(SIZE);
  });

  it("needs the decoder once none is found", async () => {
    const { state, outcome } = await startChecking();

    state.set("absent");

    expect(await outcome).toBe("needs-decoder");
  });
});

describe("a file on a device with the decoder", () => {
  it.each(["clock-xvid-mp3.avi", "h263-aac.3gp", "theora-vorbis.ogv"])(
    "is converted when the browser shows no picture: %s",
    async (name) => {
      const { engine } = startIn("present");

      await engine.open(await oldVideoFixture(name), never());

      expect(read(engine.playback).pictureSize).not.toBeNull();
      expect(await runningWorkers()).toContain("conversion-worker.ts");
    },
  );

  it("is converted when the browser plays none of its sound", async () => {
    const { engine } = startIn("present");

    const outcome = await outcomeOf(engine, await oldVideoFixture(SILENT));

    expect(outcome).toEqual(SIZE);
    expect(engine.audioTracks()).toMatchObject([
      { codec: "AC-3", playable: true },
    ]);
    expect(read(engine.currentAudioTrack)).toBe(1);
  });

  // The second one has an Audio track that only Conversion plays besides one that the
  // browser does (D3).
  it.each(["h264-aac.mp4", "ac3-audio.mkv", "vp9-opus.webm"])(
    "is left to the browser when that plays picture and sound: %s",
    async (name) => {
      const { engine } = startIn("present");

      await engine.open(await videoFixture(name), never());

      expect(read(engine.playback).pictureSize).not.toBeNull();
      expect(await runningWorkers()).toEqual([]);
    },
  );

  // Its picture is the browser's own, so Conversion would gain nothing.
  it("stays with the browser when Conversion has no sound either", async () => {
    const { engine } = startIn("present");

    const outcome = await outcomeOf(engine, await unknownSoundVideo());

    expect(outcome).toEqual(SIZE);
    expect(read(engine.currentAudioTrack)).toBeNull();
    expect(engine.audioTracks()).toMatchObject([{ codec: "A_XYZ" }]);
    await expect.poll(runningWorkers).toEqual([]);
  });
});
