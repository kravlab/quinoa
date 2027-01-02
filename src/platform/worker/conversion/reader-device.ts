// The file of the Worker as FFmpeg sees it: a device that an AheadReader answers.
import type { AheadReader } from "./ahead-reader.ts";
import type { LibAv } from "./libav.ts";

/** The name of the device; a Worker has one file. */
export const DEVICE = "input";

/** What FFmpeg calls a failed read. */
export const EIO = 5;

/** Makes the device for a file of `size` bytes. */
export async function makeReaderDevice(
  libav: LibAv,
  reader: AheadReader,
  size: number,
): Promise<void> {
  libav.onblockread = (_, position, length) =>
    void answer(libav, reader, position, length);
  await libav.mkblockreaderdev(DEVICE, size);
}

/** Has FFmpeg ask again after a read that was refused, for the same place as well. */
export function forgetRefusal(libav: LibAv): Promise<void> {
  return libav.ff_block_reader_dev_send(DEVICE, 0, null);
}

/** Answers FFmpeg with a piece of the file, or with the error of reading it. */
async function answer(
  libav: LibAv,
  reader: AheadReader,
  position: number,
  length: number,
): Promise<void> {
  try {
    const bytes = await reader.bytesAt(position, length);
    // FFmpeg knows no way to stop a search but an error.
    const refusal = bytes ? {} : { errorCode: EIO };
    await libav.ff_block_reader_dev_send(DEVICE, position, bytes, refusal);
  } catch (error) {
    await libav.ff_block_reader_dev_send(DEVICE, position, null, { error });
  }
}
