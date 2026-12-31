// How the Tracks element of an MKV or WebM is found: in front of the sound and the
// picture, or behind them, where the SeekHead tells its place.
import { describe, expect, it } from "vitest";
import { bigEndian, bytesOf } from "../../testing/bytes.ts";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import {
  audioEntry,
  EBML_HEADER,
  element,
  MKV,
  mkvBytes,
  uint,
  UNKNOWN_SIZE,
} from "../../testing/mkv-file.ts";
import { SparseFile } from "../../testing/sparse-file.ts";
import { readAudioHeader } from "../audio-header.ts";

const TRACKS = element(MKV.tracks, audioEntry(), audioEntry());
const CLUSTER = element(MKV.cluster, new Uint8Array(200));

/** A SeekHead that names the places of Info and of Tracks, in the Segment. */
const seekHead = (tracksAt: number) =>
  element(
    MKV.seekHead,
    element(
      MKV.seek,
      element(MKV.seekId, bigEndian(MKV.info)),
      uint(MKV.seekPosition, 0),
    ),
    element(
      MKV.seek,
      element(MKV.seekId, bigEndian(MKV.tracks)),
      element(MKV.seekPosition, bigEndian(tracksAt, 8)),
    ),
  );

/** How many Audio tracks the file has; null when its header is not understood. */
const countIn = async (bytes: Uint8Array) =>
  (await readAudioHeader(new FakePickedFile("film.webm", bytes)))?.tracks
    .length ?? null;

describe("the Tracks element", () => {
  it("is found in a Segment whose size is not told", async () => {
    const file = bytesOf(
      EBML_HEADER,
      bigEndian(MKV.segment),
      UNKNOWN_SIZE,
      TRACKS,
      CLUSTER,
    );

    expect(await countIn(file)).toBe(2);
  });

  it("is found behind the Clusters through the SeekHead", async () => {
    const place = seekHead(0).length + CLUSTER.length;

    expect(await countIn(mkvBytes(seekHead(place), CLUSTER, TRACKS))).toBe(2);
  });

  it("is found beyond 4 GiB without a look into the Clusters", async () => {
    const GIB = 2 ** 30;
    const start = bytesOf(EBML_HEADER, bigEndian(MKV.segment), UNKNOWN_SIZE);
    const first = start.length + seekHead(0).length;
    const second = first + 5 * GIB;
    const tracksAt = second + 5 * GIB;
    const clusterStart = bytesOf(
      bigEndian(MKV.cluster),
      [0x01],
      bigEndian(5 * GIB - 12, 7),
    );
    const file = new SparseFile(
      "film.mkv",
      tracksAt + TRACKS.length,
      new Map([
        [0, bytesOf(start, seekHead(tracksAt - start.length), clusterStart)],
        [second, clusterStart],
        [tracksAt, TRACKS],
      ]),
    );

    const header = await readAudioHeader(file);

    expect(header?.tracks).toHaveLength(2);
    expect(header?.replacementsFor(2)).toMatchObject([
      { offset: tracksAt + TRACKS.length - 2 * audioEntry().length },
    ]);
    // The header of the first Cluster tells that the sound starts there.
    expect(
      file.ranges.filter(([from, to]) => to > first + 12 && from < tracksAt),
    ).toEqual([]);
  });

  it.each([
    ["no SeekHead", [CLUSTER, TRACKS]],
    ["a SeekHead that is empty", [element(MKV.seekHead), CLUSTER, TRACKS]],
    ["a SeekHead that names another place", [seekHead(0), CLUSTER, TRACKS]],
    [
      "a SeekHead that names a place behind the end",
      [seekHead(2 ** 40), CLUSTER, TRACKS],
    ],
  ])("is not looked for behind the Clusters with %s", async (_what, all) => {
    expect(await countIn(mkvBytes(...all))).toBeNull();
  });

  it("is found with a gap in front of the Segment", async () => {
    const gap = element(MKV.void, [0, 0, 0]);
    const segment = element(MKV.segment, TRACKS);

    expect(await countIn(bytesOf(EBML_HEADER, gap, segment))).toBe(2);
  });

  it("is not looked for in anything but a Segment", async () => {
    const other = element(MKV.info, TRACKS);

    expect(await countIn(bytesOf(EBML_HEADER, other))).toBeNull();
  });
});
