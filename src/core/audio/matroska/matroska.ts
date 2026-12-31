// MKV and WebM files (Matroska, RFC 9559): where the entries of the Audio tracks
// are, and how the order of the entries is changed (ADR 0004).
import type { PickedFile } from "../../file-access.ts";
import type { AudioHeader, Container } from "../container.ts";
import {
  MAX_PARTS,
  NotUnderstood,
  numberIn,
  readAll,
} from "../header-reading.ts";
import {
  childrenOf,
  elementAt,
  elementsIn,
  MAX_HEADER_BYTES,
  uintOf,
  type Element,
} from "./ebml.ts";
import { movedInFront } from "./moved-entry.ts";
import { audioEntriesIn } from "./tracks.ts";

/** The ids of the elements on the way to the entries (RFC 9559). */
const ID = {
  ebml: 0x1a45dfa3,
  segment: 0x18538067,
  seekHead: 0x114d9b74,
  seek: 0x4dbb,
  seekId: 0x53ab,
  seekPosition: 0x53ac,
  cluster: 0x1f43b675,
  tracks: 0x1654ae6b,
} as const;

/** The element of the file that starts at `at`, by its header alone. */
async function elementOf(file: PickedFile, at: number): Promise<Element> {
  // Such as after an element whose size is not told.
  if (at >= file.size) throw new NotUnderstood("The file ends too early.");
  const { id, data, end } = elementAt(await file.read(at, MAX_HEADER_BYTES), 0);
  return { id, start: at, data: at + data, end: at + end };
}

/**
 * The elements of the file from `from` on, by their headers alone. It rejects
 * with NotUnderstood where the file ends and when there are too many.
 */
async function* elementsOf(
  file: PickedFile,
  from: number,
): AsyncGenerator<Element, never> {
  let at = from;
  for (let count = 0; count < MAX_PARTS; count += 1) {
    const element = await elementOf(file, at);
    yield element;
    at = element.end;
  }
  throw new NotUnderstood("Too many elements.");
}

/** The Segment of the file, which holds everything but the EBML header. */
async function findSegment(file: PickedFile): Promise<Element> {
  const elements = elementsOf(file, 0);
  let element = await elements.next();
  while (element.value.id !== ID.segment) element = await elements.next();
  return element.value;
}

/** The bytes of the data of an element of the file. */
const readDataOf = (file: PickedFile, { data, end }: Element) =>
  readAll(file, data, end - data);

/**
 * Where a SeekHead with this data has the Tracks element, counted from the start
 * of the data of the Segment; null when it does not tell.
 */
function tracksPositionIn(seekHead: Uint8Array): number | null {
  for (const seek of elementsIn(seekHead)) {
    if (seek.id !== ID.seek) continue;
    const children = childrenOf(seekHead, seek);
    const id = children.get(ID.seekId);
    const position = children.get(ID.seekPosition);
    if (id && position && uintOf(seekHead, id) === ID.tracks) {
      return uintOf(seekHead, position);
    }
  }
  return null;
}

/**
 * The Tracks element of the file. Mostly it is in front of the Clusters, which
 * hold the sound and the picture; where it is behind them, a SeekHead in front
 * tells its place, so that the Clusters need not be walked over.
 */
async function findTracks(file: PickedFile): Promise<Element> {
  const segment = await findSegment(file);
  const seekHeads: Element[] = [];
  for await (const element of elementsOf(file, segment.data)) {
    if (element.id === ID.tracks) return element;
    if (element.id === ID.seekHead) seekHeads.push(element);
    if (element.id === ID.cluster) break;
  }
  for (const seekHead of seekHeads) {
    const position = tracksPositionIn(await readDataOf(file, seekHead));
    if (position === null) continue;
    const named = await elementOf(file, segment.data + position);
    if (named.id === ID.tracks) return named;
  }
  throw new NotUnderstood("No Tracks element was found.");
}

/** MKV and WebM, which are the same format. */
export const matroska: Container = {
  recognizes: (start) => numberIn(start.subarray(0, 4)) === ID.ebml,
  async read(file): Promise<AudioHeader> {
    const tracksElement = await findTracks(file);
    const { data } = tracksElement;
    const bytes = await readDataOf(file, tracksElement);
    const entries = audioEntriesIn(bytes);
    const tracks = entries.map(({ track }) => track);
    return {
      tracks,
      heardFirst: (playable) =>
        tracks.find(({ number }) => playable.has(number))?.number ?? null,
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
