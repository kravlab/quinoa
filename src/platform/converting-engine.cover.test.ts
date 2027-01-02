// A file with a cover, which FFmpeg makes a picture stream of, in the engine that
// converts: the cover is not a picture to play.
import { describe, expect, it } from "vitest";
import {
  clipWithCover,
  soundWithCover,
  unknownFilmWithCover,
} from "./testing/asf-cover.ts";
import { untilShown } from "./testing/shown-colour.ts";
import { shownNumber } from "./testing/test-picture.ts";
import {
  never,
  openConverted,
  startConvertingEngine,
} from "./testing/video-harness.ts";

describe("a file with a cover in front of its film", () => {
  it("plays the film, not the cover", async () => {
    const { engine, video } = await openConverted(await clipWithCover());

    expect([video.videoWidth, video.videoHeight]).toEqual([160, 90]);
    const shown: number[] = [];
    for (const ms of [500, 1505]) {
      await untilShown(video, () => engine.seekTo(ms));
      shown.push(await shownNumber(video));
    }
    expect(shown).toEqual([11, 36]);
  });

  it.each([
    ["the film cannot be decoded", unknownFilmWithCover],
    ["there is only a sound besides", soundWithCover],
  ])("is refused when %s (OPEN-17)", async (_, makeFile) => {
    const { engine } = startConvertingEngine();

    await expect(engine.open(await makeFile(), never())).rejects.toMatchObject({
      reason: "unsupported",
    });
  });
});
