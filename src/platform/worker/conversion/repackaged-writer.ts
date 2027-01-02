// What makes the fragments of a stream that is only repackaged.
import {
  FragmentWriter,
  type OnFragment,
  type TrackWriter,
} from "./fragment-writer.ts";
import type { LibAv } from "./libav.ts";
import { Mp3Writer } from "./mp3-writer.ts";
import type { CopiedStream, Mp3Stream } from "./muxed-stream.ts";

/** Opens the writer for `stream` from `from` on, as `FragmentWriter.open`. */
export async function openWriter(
  libav: LibAv,
  stream: CopiedStream | Mp3Stream,
  from: number,
  onFragment: OnFragment,
): Promise<TrackWriter> {
  return stream.container === "mpeg"
    ? new Mp3Writer(stream, from, onFragment)
    : FragmentWriter.open(libav, stream, from, onFragment);
}
