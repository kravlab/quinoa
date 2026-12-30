// The Video fingerprint with a real SHA-256 (QA-27). The expected keys were
// computed apart from the code under test, with `hashlib` of Python over the
// bytes `madeFile` describes; they change only with a new rule version.
import { describe, expect, it } from "vitest";
import type { PickedFile } from "./file-access.ts";
import type { Hasher } from "./hasher.ts";
import { FakeHasher } from "./testing/fake-hasher.ts";
import { FakePickedFile } from "./testing/fake-picked-file.ts";
import { FINGERPRINT_RULES } from "./video-fingerprint.ts";

/** SHA-256 of the runtime the test runs in. */
const hasher: Hasher = {
  async digest(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
    return new Uint8Array(digest);
  },
};

/**
 * The byte at `offset` of every made file: the number of its group of four,
 * low byte first. So no two parts of a file are alike, and a read at a wrong
 * offset, or a byte taken twice, changes the key.
 */
function byteAt(offset: number): number {
  return (Math.floor(offset / 4) >>> (8 * (offset % 4))) & 0xff;
}

/**
 * A file of `size` bytes, made as they are read, so that it can be larger than
 * memory. `asked` records each read as its offset and length.
 */
function madeFile(size: number) {
  const asked: [number, number][] = [];
  const file: PickedFile = {
    name: "made.mp4",
    size,
    read(offset, length) {
      asked.push([offset, length]);
      const there = Math.max(0, Math.min(length, size - offset));
      return Promise.resolve(
        Uint8Array.from({ length: there }, (_, i) => byteAt(offset + i)),
      );
    },
  };
  return { file, asked };
}

/** The key the newest rule gives a made file of `size` bytes. */
function keyOf(size: number): Promise<string> {
  return FINGERPRINT_RULES[0].compute(madeFile(size).file, hasher);
}

describe("the Video fingerprint by rule v1", () => {
  it("keys an empty file by the digest of nothing", async () => {
    expect(await keyOf(0)).toBe(
      "v1:0:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });

  it("hashes a file of 128 KiB and one byte by its two ends", async () => {
    expect(await keyOf(131_073)).toBe(
      "v1:131073:0b279ba6649be4e4f66253f3e40faafcfcffd2a94980db3802df440e243d100d",
    );
  });

  it("hashes all of a file of exactly 128 KiB, in one read", async () => {
    const { file, asked } = madeFile(131_072);

    expect(await FINGERPRINT_RULES[0].compute(file, hasher)).toBe(
      "v1:131072:55cbe1972bf5e6d07c7743eb8e27ca8912e950d6a8f73a34a082610cbeefa0ee",
    );
    expect(asked).toEqual([[0, 131_072]]);
  });

  it("reads only the two ends of a larger file", async () => {
    const { file, asked } = madeFile(300_000);

    expect(await FINGERPRINT_RULES[0].compute(file, hasher)).toBe(
      "v1:300000:76ce0e442791efccc43584df81b3cac9e765fed1130cd1f9083d4cdd3173e818",
    );
    expect(asked).toEqual([
      [0, 65_536],
      [234_464, 65_536],
    ]);
  });

  it("keeps full precision above 4 GiB", async () => {
    const { file, asked } = madeFile(5_368_709_123);

    expect(await FINGERPRINT_RULES[0].compute(file, hasher)).toBe(
      "v1:5368709123:896d3942600075465276c2a7509d7d5d755c575b18e713ca37000caf8f4108e1",
    );
    expect(asked).toEqual([
      [0, 65_536],
      [5_368_643_587, 65_536],
    ]);
  });

  // OPEN-13: the MVP adds no protection against this.
  it("gives one key to files that differ only between their ends", async () => {
    const { file } = madeFile(300_000);
    const other: PickedFile = {
      name: "other.mp4",
      size: file.size,
      async read(offset, length) {
        const bytes = await file.read(offset, length);
        // Every byte in the middle is another one.
        return bytes.map((byte, i) => {
          const at = offset + i;
          return at >= 65_536 && at < 234_464 ? byte ^ 0xff : byte;
        });
      },
    };

    expect(await FINGERPRINT_RULES[0].compute(other, hasher)).toBe(
      await keyOf(300_000),
    );
  });

  it("rejects as the read does", async () => {
    const cause = new Error("The file is gone.");
    const file = new FakePickedFile("gone.mp4", new Uint8Array(10));
    file.makeUnreadable(cause);

    await expect(FINGERPRINT_RULES[0].compute(file, hasher)).rejects.toBe(
      cause,
    );
  });

  it("rejects as the digest does", async () => {
    const cause = new Error("no hashing");
    const failing = new FakeHasher();
    failing.failWith(cause);

    await expect(
      FINGERPRINT_RULES[0].compute(madeFile(10).file, failing),
    ).rejects.toBe(cause);
  });
});
