// Which picked files have their header read.
import { describe, expect, it } from "vitest";
import { FakePickedFile } from "../testing/fake-picked-file.ts";
import { audioEntry, mkvWithTracks } from "../testing/mkv-file.ts";
import { readAudioHeader } from "./audio-header.ts";

const MKV_FILE = mkvWithTracks(audioEntry());

describe("readAudioHeader", () => {
  it.each(["a.mkv", "a.webm", "a.mp4", "a.m4v", "a.mov", "A.B.MKV"])(
    "tells the format of %s by its content",
    async (name) => {
      const header = await readAudioHeader(new FakePickedFile(name, MKV_FILE));

      expect(header?.tracks).toHaveLength(1);
    },
  );

  it.each(["a.3gp", "a.avi", "mkv", "a.mkv.txt"])(
    "gives null for %s without reading it",
    async (name) => {
      const file = new FakePickedFile(name, MKV_FILE);

      expect(await readAudioHeader(file)).toBeNull();
      expect(file.reads).toBe(0);
    },
  );

  it.each([
    ["nothing", []],
    ["another format", [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56]],
    ["zeros", new Array<number>(64).fill(0)],
    ["the first bytes of an MKV alone", [0x1a, 0x45]],
    ["an MKV with another first byte", MKV_FILE.with(0, 0x1b)],
  ])("gives null for a file that holds %s", async (_what, bytes) => {
    const file = new FakePickedFile("film.mkv", Uint8Array.from(bytes));

    expect(await readAudioHeader(file)).toBeNull();
  });

  it.each([0, 1, 2, 3, 4])(
    "rejects as reading the file does after %i reads",
    async (good) => {
      const file = new FakePickedFile("film.mkv", MKV_FILE);
      const gone = new RangeError("The file is gone.");
      const { name, size } = file;

      const header = readAudioHeader({
        name,
        size,
        async read(offset, length) {
          if (file.reads === good) throw gone;
          return file.read(offset, length);
        },
      });

      await expect(header).rejects.toBe(gone);
    },
  );
});
