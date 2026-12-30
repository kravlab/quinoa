// The unpacking of the dictionary Worker (DICT-5). It needs nothing that only a
// Worker has, so the page can check it.
import { describe, expect, it } from "vitest";
import { describeUnpackGzipContract } from "../core/dictionaries/gzip.contract.ts";
import { unpackGzip } from "./worker/unpack-gzip.ts";

describeUnpackGzipContract("unpackGzip", () => unpackGzip);

describe("unpackGzip", () => {
  // A cancelled import stops reading in the middle of a file.
  it("ends its input when the consumer stops early", async () => {
    const packed = new Blob(["-".repeat(1024 * 1024)])
      .stream()
      .pipeThrough(new CompressionStream("gzip"));
    const member = new Uint8Array(await new Response(packed).arrayBuffer());
    let ended = false;
    /** Gives the member byte by byte and notes its own end. */
    async function* input(): AsyncGenerator<Uint8Array> {
      try {
        for (const byte of member) yield Uint8Array.of(byte);
      } finally {
        ended = true;
      }
    }

    for await (const chunk of unpackGzip(input())) {
      expect(chunk.length).toBeGreaterThan(0);
      break;
    }

    await expect.poll(() => ended).toBe(true);
  });
});
