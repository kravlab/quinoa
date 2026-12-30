import { expect, it } from "vitest";
import { describeUnpackGzipContract } from "../dictionaries/gzip.contract.ts";
import { fakeUnpackGzip } from "./fake-unpack-gzip.ts";

describeUnpackGzipContract("fakeUnpackGzip", () => fakeUnpackGzip);

it("refuses a block that is not stored, which is no damage", async () => {
  /** "a" as zlib packs it: a block of type 1. */
  async function* packed(): AsyncGenerator<Uint8Array> {
    yield Uint8Array.of(0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3, 0x4b, 4, 0, 0, 0);
  }

  await expect(fakeUnpackGzip(packed()).next()).rejects.toThrow(
    "The fake knows only stored blocks.",
  );
});
