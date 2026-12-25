// What every Hasher must do (QA-2). The same suite checks the platform
// implementation in Chrome and the fake the unit tests use, so that the fake
// cannot drift from the real thing.
//
// The expected digests are the published test vectors of SHA-256 (FIPS 180-2).
import { describe, expect, it } from "vitest";
import type { Hasher } from "./hasher.ts";

/** The bytes of ASCII text. */
function ascii(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** A digest as it is published: in lower-case hexadecimal. */
function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeHasherContract(
  name: string,
  setup: () => Hasher,
): void {
  /** The SHA-256 of `bytes` as text. */
  const digestOf = async (bytes: Uint8Array) =>
    hex(await setup().digest(bytes));

  describe(`${name} as Hasher`, () => {
    it("digests no bytes", async () => {
      expect(await digestOf(new Uint8Array())).toBe(
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      );
    });

    it("digests a short message", async () => {
      expect(await digestOf(ascii("abc"))).toBe(
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      );
    });

    // 56 bytes: the length no longer fits the first block of 64.
    it("digests a message that needs a second block", async () => {
      const message =
        "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq";

      expect(await digestOf(ascii(message))).toBe(
        "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
      );
    });

    it("digests a million bytes", async () => {
      expect(await digestOf(ascii("a".repeat(1_000_000)))).toBe(
        "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0",
      );
    });

    it("digests only what a view shows, and leaves it as it was", async () => {
      const buffer = ascii("xx-abc-yy");
      const view = buffer.subarray(3, 6);

      expect(await digestOf(view)).toBe(
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      );
      expect(buffer).toEqual(ascii("xx-abc-yy"));
    });
  });
}
