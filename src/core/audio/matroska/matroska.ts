// MKV and WebM files (Matroska, RFC 9559): where the entries of the Audio tracks
// are, and how the order of the entries is changed (ADR 0004).
import { numberIn } from "../../containers/header-reading.ts";
import { findTracks, readDataOf } from "../../containers/matroska-tracks.ts";
import { firstHeard, type AudioHeader, type Container } from "../container.ts";
import { movedInFront } from "./moved-entry.ts";
import { audioEntriesIn } from "./tracks.ts";

/** The id of the element that such a file starts with (RFC 8794). */
const EBML_ID = 0x1a45dfa3;

/** MKV and WebM, which are the same format. */
export const matroska: Container = {
  recognizes: (start) => numberIn(start.subarray(0, 4)) === EBML_ID,
  async read(file): Promise<AudioHeader> {
    const tracksElement = await findTracks(file);
    const { data } = tracksElement;
    const bytes = await readDataOf(file, tracksElement);
    const entries = audioEntriesIn(bytes);
    const tracks = entries.map(({ track }) => track);
    return {
      tracks,
      heardFirst: (playable) => firstHeard(tracks, playable),
      replacementsFor(number) {
        const [first] = entries;
        const chosen = entries[number - 1];
        if (!first || !chosen || chosen === first) return [];
        return movedInFront(bytes, chosen.entry, first.entry).map((one) => ({
          ...one,
          offset: data + one.offset,
        }));
      },
    };
  },
};
