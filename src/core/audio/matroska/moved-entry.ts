// How the entry of an Audio track is moved within the Tracks element: Chromium
// plays the first Audio track of the file that it can decode (ADR 0004).
import type { Replacement } from "../container.ts";
import { crc32 } from "./crc32.ts";
import { elementAt, type Element } from "../../containers/ebml.ts";

/** The id of the checksum over all that follows it in its parent (RFC 8794). */
const CRC_32 = 0xbf;

/** The checksum in front of the entries; null when there is none. */
function checksumIn(bytes: Uint8Array): Element | null {
  const first = elementAt(bytes, 0);
  return first.id === CRC_32 && first.end - first.data === 4 ? first : null;
}

/** The checksum that `bytes` needs once `change` is made in it. */
function checksumAfter(
  bytes: Uint8Array,
  checksum: Element,
  change: Replacement,
): Replacement {
  const changed = bytes.slice();
  changed.set(change.bytes, change.offset);
  return {
    offset: checksum.data,
    bytes: crc32(changed.subarray(checksum.end)),
  };
}

/**
 * What changes in `bytes`, the data of a Tracks element, when the entry `chosen`
 * is moved in front of `first`, the first entry of an Audio track. All others
 * keep their order, and the length stays the same. The offsets are within
 * `bytes`, in ascending order.
 */
export function movedInFront(
  bytes: Uint8Array,
  chosen: Element,
  first: Element,
): readonly Replacement[] {
  const moved = new Uint8Array(chosen.end - first.start);
  moved.set(bytes.subarray(chosen.start, chosen.end));
  moved.set(
    bytes.subarray(first.start, chosen.start),
    chosen.end - chosen.start,
  );
  const move = { offset: first.start, bytes: moved };
  const checksum = checksumIn(bytes);
  return checksum ? [checksumAfter(bytes, checksum, move), move] : [move];
}
