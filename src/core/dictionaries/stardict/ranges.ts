// How the articles are cut out of the .dict while it is read once from start to
// end: a large one never has to fit in memory, and a packed one needs no jumps.
import { ImportFailure } from "../dictionary-importer.ts";
import type { Entries } from "./entries.ts";
import { concatenated } from "../file-chunks.ts";

/** The article of one entry, still as the .dict has it. */
export interface Range {
  /** The number of the entry in the .idx. */
  readonly index: number;
  /** A view of what was read, which other articles may show too. */
  readonly bytes: Uint8Array;
}

/** The numbers of the entries in the order in which their articles start. */
function byOffset({ count, offset }: Entries): Uint32Array {
  const offsets = Float64Array.from({ length: count }, (_, index) =>
    offset(index),
  );
  return Uint32Array.from(offsets.keys()).sort(
    (a, b) => offsets[a]! - offsets[b]! || a - b,
  );
}

/**
 * The articles of all entries, those that end in one chunk of the .dict together.
 * Several entries may have the same or overlapping articles. In memory are at
 * most the chunk and what was read of the article that is not complete yet.
 */
export async function* rangesIn(
  dict: AsyncIterable<Uint8Array>,
  entries: Entries,
): AsyncGenerator<readonly Range[]> {
  const order = byOffset(entries);
  /** How many of `order` were given. */
  let given = 0;
  /** What was read and is still needed, from `start` to `end` in the .dict. */
  let held: Uint8Array[] = [];
  let start = 0;
  let end = 0;
  /** Where the next article to give starts; none starts at infinity. */
  const nextStart = () =>
    given < order.length ? entries.offset(order[given]!) : Infinity;
  /** Where it ends. */
  const nextEnd = () =>
    given < order.length ? nextStart() + entries.size(order[given]!) : Infinity;

  for await (const chunk of dict) {
    held.push(chunk);
    end += chunk.length;
    if (nextEnd() <= end) {
      const bytes = concatenated(held);
      const batch: Range[] = [];
      for (; nextEnd() <= end; given += 1) {
        const range = bytes.subarray(nextStart() - start, nextEnd() - start);
        batch.push({ index: order[given]!, bytes: range });
      }
      // A copy, for the rest not to keep all of `bytes` in memory.
      const kept = Math.min(nextStart(), end);
      held = [bytes.slice(kept - start)];
      start = kept;
      yield batch;
    } else if (nextStart() >= end) {
      held = [];
      start = end;
    }
  }
  if (given < order.length) {
    throw new ImportFailure("damaged", "An article is not in the .dict.");
  }
}
