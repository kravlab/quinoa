// Files with something behind their data that is no video, in the engine that converts: a
// download that took its room on the disk in advance leaves zeros there.
import { expect, it } from "vitest";
import { read } from "../core/observable.ts";
import { LocalFile } from "./local-file.ts";
import { repeatedClock } from "./testing/repeated-avi.ts";
import { colourAfter } from "./testing/shown-colour.ts";
import { oldVideoFixture } from "./testing/video-files.ts";
import { openConverted, reach } from "./testing/video-harness.ts";

/** `file` with 400 MB of zeros behind it, which take the memory of one. */
function withZeros({ file }: LocalFile): LocalFile {
  const zeros = new Blob([new Uint8Array(1e6)]);
  const all = [file, ...Array<Blob>(400).fill(zeros)];
  return new LocalFile(new File(all, file.name, { type: file.type }));
}

/** Milliseconds that opening may take on a loaded machine. */
const SOON = 5000;

it.each(["clock-xvid-mp3.avi", "h264-aac.flv"])(
  "opens %s soon and plays all of it",
  async (name) => {
    const file = withZeros(await oldVideoFixture(name));
    const start = performance.now();

    const { engine } = await openConverted(file);

    expect(performance.now() - start).toBeLessThan(SOON);
    engine.setSpeed(8);
    await engine.play();
    await reach(engine, ({ ended }) => ended);
    expect(read(engine.playback).error).toBeNull();
  },
);

it("finds the asked picture behind a hole in a file without an index", async () => {
  const { file } = await repeatedClock({ times: 900, hasIndex: false });
  const middle = file.size / 2;
  const hole = new Uint8Array(20e6);
  const { video, engine } = await openConverted(
    new LocalFile(
      new File([file.slice(0, middle), hole, file.slice(middle)], file.name),
    ),
  );

  const start = performance.now();
  // In the middle of a colour, as some of a picture is lost at the hole.
  const shown = await colourAfter(video, () => engine.seekTo(6_004_500));

  expect(shown).toBe("magenta");
  expect(performance.now() - start).toBeLessThan(SOON);
});

it("ends a long video in time", async () => {
  const { engine, video } = await openConverted(
    withZeros(await repeatedClock({ times: 450, hasIndex: true })),
  );
  const start = performance.now();

  const shown = await colourAfter(video, () => engine.seekTo(3_598_500));
  await engine.play();
  await reach(engine, ({ ended }) => ended);

  expect(shown).toBe("white");
  expect(performance.now() - start).toBeLessThan(SOON);
});
