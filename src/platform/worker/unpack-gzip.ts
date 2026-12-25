// Unpacks gzip and dictzip with the browser's own DecompressionStream (DICT-5).
import { DamagedGzip, type UnpackGzip } from "../../core/dictionaries/gzip.ts";

/** The UnpackGzip of the app. */
export const unpackGzip: UnpackGzip = async function* (packed) {
  const input = packed[Symbol.asyncIterator]();
  /** What the input rejected with; the stream itself would hide where from. */
  let inputFailure: { readonly cause: unknown } | null = null;
  const source = new ReadableStream<BufferSource>(
    {
      /** Passes the next chunk of the input on, or its end or failure. */
      async pull(controller) {
        try {
          const { done, value } = await input.next();
          if (done) controller.close();
          // The typing allows shared memory, which no chunk of a file is in.
          else controller.enqueue(value as Uint8Array<ArrayBuffer>);
        } catch (cause) {
          inputFailure = { cause };
          controller.error(cause);
        }
      },
      /** Ends the input, of which nothing more is read. */
      async cancel() {
        await input.return?.();
      },
    },
    // Nothing is read ahead of what the unpacking asks for.
    { highWaterMark: 0 },
  );
  const reader = source
    .pipeThrough(new DecompressionStream("gzip"))
    .getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } catch (cause) {
    throw failureOf(inputFailure, cause);
  } finally {
    // Ends the input when the consumer has stopped early. After a failure it
    // only rejects with that failure once more.
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
};

/** What to reject with: the input's own error, or else the data is damaged. */
function failureOf(
  inputFailure: { readonly cause: unknown } | null,
  cause: unknown,
): unknown {
  return inputFailure ? inputFailure.cause : new DamagedGzip({ cause });
}
