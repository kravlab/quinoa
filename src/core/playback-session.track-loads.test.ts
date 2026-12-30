// Loads of Subtitle tracks that end late, are given up or are refused (SUB-12,
// SUB-43).
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { settled } from "./testing/app-harness.ts";
import { srtFile } from "./testing/srt-file.ts";
import { withSession } from "./testing/tracks-harness.ts";

describe("a load of a Subtitle track that is still going on", () => {
  it.each([
    { read: "succeeds", cause: null },
    { read: "fails", cause: new Error("gone") },
  ])(
    "gives way to a newer load into its place, also when its read $read",
    async ({ cause }) => {
      const harness = await withSession();
      // A file that would be reported as unparsable.
      const older = srtFile("older.srt", "");
      const release = older.holdReads();
      const loading = harness.place(1).load(older);

      await harness.place(1).load(srtFile("newer.srt"));
      if (cause) older.makeUnreadable(cause);
      release();
      await loading;

      expect(harness.track(1).fileName).toBe("newer.srt");
      expect(harness.logger.entries).toEqual([]);
      expect(harness.notices).toEqual([]);
    },
  );

  // Whenever the unload comes, also in the turn between the end of the read and
  // the track: a later turn finds the track loaded, and unloads it.
  it("is cancelled by unloading its place, at any moment (SUB-43)", async () => {
    for (let turns = 0; turns < 10; turns++) {
      const harness = await withSession();
      const loading = harness.place(1).load(srtFile("en.srt", ""));
      for (let turn = 0; turn < turns; turn++) await Promise.resolve();

      harness.place(1).unload();
      await loading;
      await settled();

      expect(harness.trackOrNull(1), `after ${turns} turns`).toBeNull();
    }
  });

  it("goes on when the other place is loaded or unloaded", async () => {
    const harness = await withSession();
    const file = srtFile("en.srt");
    const release = file.holdReads();
    const loading = harness.place(1).load(file);

    await harness.place(2).load(srtFile("cs.srt"));
    harness.place(2).unload();
    release();
    await loading;

    expect(harness.track(1).fileName).toBe("en.srt");
    expect(harness.trackOrNull(2)).toBeNull();
  });
});

describe("a closed Playback session", () => {
  it("loads no file any more, and does not read one", async () => {
    const harness = await withSession();
    const { tracks } = harness.session;
    const place = harness.place(1);
    await harness.open("next.mp4");
    const file = srtFile("en.srt", "");

    await place.load(file);

    expect(file.reads).toBe(0);
    expect(read(tracks[1])).toBeNull();
    expect(harness.logger.entries).toEqual([]);
  });

  it("lets nothing be done with the tracks it had", async () => {
    const harness = await withSession();
    const place = harness.place(1);
    await place.load(srtFile("en.srt", ""));
    const track = harness.track(1);
    /** All that can be set on the track, to see that it stays as it was. */
    const state = () => [
      read(track.visible),
      read(track.fontSizePercent),
      read(track.encoding).encoding,
    ];
    const before = state();
    await harness.open("next.mp4");
    const reported = harness.logger.entries.length;

    place.toggleVisible();
    place.setFontSize(8);
    place.setEncoding("windows-1252");
    place.unload();

    expect(state()).toEqual(before);
    expect(harness.logger.entries).toHaveLength(reported);
  });
});

describe("a place without a Subtitle track", () => {
  it("takes no change, and the next track starts with the defaults", async () => {
    const harness = await withSession();
    const place = harness.place(2);

    place.toggleVisible();
    place.setFontSize(8);
    place.setEncoding("windows-1252");
    place.unload();

    expect(harness.trackOrNull(2)).toBeNull();
    expect(harness.logger.entries).toEqual([]);
    await place.load(srtFile("cs.srt"));
    const track = harness.track(2);
    expect(read(track.visible)).toBe(true);
    expect(read(track.fontSizePercent)).toBe(5);
    expect(read(track.encoding).chosenBy).toBe("utf-8");
  });
});
