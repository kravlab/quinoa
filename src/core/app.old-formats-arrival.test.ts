// A decoder of old video formats that arrives while a video is being opened
// (ADR 0005), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import {
  audioTrack,
  currentAudioOf,
  openWithAudio,
} from "./testing/audio-tracks.ts";
import { FakeConversionDecoder } from "./testing/fake-conversion-decoder.ts";

/** Sound that the browser cannot decode. */
const UNPLAYABLE = [audioTrack(1, { codec: "AC-3", playable: false })];

/** Has the decoder downloaded and waits as `open` does. */
async function download(harness: AppHarness): Promise<void> {
  harness.app.commands.run({ id: "app.download-decoder" });
  await settled();
}

/**
 * Picks the video with that sound and holds its opening back after its engine has
 * opened it, while its Video state is looked up; returns what lets it go on.
 */
async function pickHeld(harness: AppHarness): Promise<() => void> {
  const letGo = harness.hasher.hold();
  await openWithAudio(harness, UNPLAYABLE);
  return letGo;
}

describe("the decoder arriving while a video without its sound opens", () => {
  it("has it opened again with sound, once", async () => {
    const harness = new AppHarness({
      conversionDecoder: new FakeConversionDecoder({ state: "downloading" }),
    });
    const letGo = await pickHeld(harness);
    harness.nextOpen({
      durationMs: 10_000,
      audioTracks: [audioTrack(1, { codec: "AC-3" })],
    });

    await download(harness);
    letGo();
    await settled();

    expect(read(harness.conversionDecoder.state)).toBe("present");
    expect(harness.engines).toHaveLength(2);
    expect(harness.engines[0]!.closed).toBe(true);
    expect(currentAudioOf(harness)).toBe(1);
    expect(harness.notices).toEqual([]);
  });

  it("has it opened again also when it was found lacking after the pick", async () => {
    const harness = new AppHarness({
      conversionDecoder: new FakeConversionDecoder({ state: "checking" }),
    });
    const letGo = await pickHeld(harness);

    // Looked at and found absent, then downloaded, all while the video opens.
    await harness.conversionDecoder.download();
    letGo();
    await settled();

    expect(harness.engines).toHaveLength(2);
  });

  // Its conversion failed, or nothing can decode its sound: opening it once more
  // would be for nothing.
  it.each([
    { when: "from the start", state: "present" },
    { when: "since a download before the pick", state: "absent" },
  ] as const)(
    "is not opened again when the decoder was there $when",
    async ({ state }) => {
      const harness = new AppHarness({
        conversionDecoder: new FakeConversionDecoder({ state }),
      });
      await download(harness);

      await openWithAudio(harness, UNPLAYABLE);

      expect(harness.engines).toHaveLength(1);
      expect(harness.notices).toEqual([]);
    },
  );
});
