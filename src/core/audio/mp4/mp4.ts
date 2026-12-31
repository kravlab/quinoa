// MP4, M4V and QuickTime files (ISO/IEC 14496-12): where the boxes of the Audio
// tracks are, and how one of them is enabled (ADR 0004).
import { firstHeard, type AudioHeader, type Container } from "../container.ts";
import { NotUnderstood } from "../header-reading.ts";
import { BoxReader, typeIn, type Box } from "./boxes.ts";
import { audioTrakIn, ENABLED, type AudioTrak } from "./traks.ts";

/** The `moov` box of the file, which describes its tracks. */
async function findMovie(reader: BoxReader): Promise<Box> {
  for await (const box of reader.topLevel()) {
    if (box.type === "moov") return box;
  }
  throw new NotUnderstood("No moov box was found.");
}

/** The Audio tracks that the `moov` box describes, in its order. */
async function audioTraksIn(
  reader: BoxReader,
  movie: Box,
): Promise<AudioTrak[]> {
  const found: AudioTrak[] = [];
  for await (const box of reader.inside(movie)) {
    if (box.type !== "trak") continue;
    const audio = await audioTrakIn(reader, box, found.length + 1);
    if (audio) found.push(audio);
  }
  return found;
}

/** The first box of a file, of which old QuickTime files have no `ftyp`. */
const FIRST_BOXES = ["ftyp", "moov", "mdat", "wide", "free", "skip"];

/** MP4, M4V and QuickTime, which are the same format in what Quinoa reads. */
export const mp4: Container = {
  recognizes: (start) => FIRST_BOXES.includes(typeIn(start.subarray(4, 8))),
  async read(file): Promise<AudioHeader> {
    const reader = new BoxReader(file);
    const traks = await audioTraksIn(reader, await findMovie(reader));
    const tracks = traks.map(({ track }) => track);
    return {
      tracks,
      // A disabled one never takes the place of the enabled ones: Chromium then
      // plays silence.
      heardFirst: (playable) =>
        firstHeard(
          tracks.filter(({ isDefault }) => isDefault),
          playable,
        ),
      replacementsFor(chosen) {
        if (!tracks.some(({ number }) => number === chosen)) return [];
        return traks
          .filter(({ track }) => track.isDefault !== (track.number === chosen))
          .map(({ flagsAt, flags }) => ({
            offset: flagsAt,
            bytes: Uint8Array.of(flags ^ ENABLED),
          }));
      },
    };
  },
};
