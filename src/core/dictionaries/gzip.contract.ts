// What every UnpackGzip must do (QA-2). The same suite checks the platform
// implementation and the fake the unit tests use. Its members are written by hand
// with stored blocks, the only ones the fake knows.
import { describe, expect, it } from "vitest";
import { DamagedGzip, type UnpackGzip } from "./gzip.ts";

/** The bytes of a binary literal, one byte per character. */
const bytes = (literal: string) =>
  Uint8Array.from(literal, (character) => character.charCodeAt(0));

/** Magic, deflate, no flags, no time, no extra flags, Unix. */
const HEADER = "\x1f\x8b\x08\0\0\0\0\0\0\x03";
/** Two stored blocks, "hello" and " world", each after its size. */
const BLOCKS = "\0\x05\0\xfa\xffhello" + "\x01\x06\0\xf9\xff world";
/** The CRC-32 of "hello world" and its length. */
const TRAILER = "\x85\x11\x4a\x0d" + "\x0b\0\0\0";
/** "hello world" as a whole member. */
const MEMBER = HEADER + BLOCKS + TRAILER;

/** The chunks as the input of an UnpackGzip. */
async function* input(...chunks: Uint8Array[]): AsyncGenerator<Uint8Array> {
  yield* chunks;
}

/** Runs the contract against one implementation; `create` is called per test. */
export function describeUnpackGzipContract(
  name: string,
  create: () => UnpackGzip,
): void {
  /** Everything that `packed` unpacks into, as a binary literal. */
  async function unpacked(packed: AsyncIterable<Uint8Array>): Promise<string> {
    let text = "";
    for await (const chunk of create()(packed)) {
      text += String.fromCharCode(...chunk);
    }
    return text;
  }

  describe(`${name} as UnpackGzip`, () => {
    it("unpacks a member of several blocks", async () => {
      expect(await unpacked(input(bytes(MEMBER)))).toBe("hello world");
    });

    it("takes the input split at any place, also into empty chunks", async () => {
      const member = bytes(MEMBER);
      for (let at = 0; at <= member.length; at += 1) {
        const halves = input(member.slice(0, at), member.slice(at));
        expect(await unpacked(halves), `split at ${at}`).toBe("hello world");
      }
      const single = Array.from(member, (byte) => Uint8Array.of(byte));
      expect(await unpacked(input(...single))).toBe("hello world");
    });

    // The flags announce an extra field, here dictzip's "RA" of one chunk of 11
    // bytes, and a file name.
    it("reads past the fields that dictzip adds to the header", async () => {
      const extra = "\x0c\0RA\x08\0\x01\0\x0b\0\x01\0\x15\0";
      const header = "\x1f\x8b\x08\x0c\0\0\0\0\0\x03" + extra + "a.dict\0";

      expect(await unpacked(input(bytes(header + BLOCKS + TRAILER)))).toBe(
        "hello world",
      );
    });

    it("unpacks a member of nothing", async () => {
      const nothing = HEADER + "\x01\0\0\xff\xff" + "\0".repeat(8);

      expect(await unpacked(input(bytes(nothing)))).toBe("");
    });

    it("rejects a member cut off anywhere, also before its start", async () => {
      const member = bytes(MEMBER);
      for (let end = 0; end < member.length; end += 1) {
        await expect(
          unpacked(input(member.slice(0, end))),
          `cut to ${end} bytes`,
        ).rejects.toThrow(DamagedGzip);
      }
      await expect(unpacked(input())).rejects.toThrow(DamagedGzip);
    });

    it.each([
      { what: "another magic", member: `PK${MEMBER.slice(2)}` },
      {
        what: "another CRC than its data",
        member: MEMBER.replace("\x85", "\x86"),
      },
      {
        what: "another length than its data",
        member: MEMBER.replace("\x0b", "\x0c"),
      },
      { what: "bytes after it", member: `${MEMBER}\0` },
    ])("rejects a member with $what", async ({ member }) => {
      await expect(unpacked(input(bytes(member)))).rejects.toThrow(DamagedGzip);
    });

    it.each([
      { when: "at once", before: "" },
      { when: "inside the member", before: MEMBER.slice(0, 20) },
      { when: "after the member", before: MEMBER },
    ])("rejects with the error of an input failing $when", async (input) => {
      const error = new Error("The file is gone.");
      /** Gives the first bytes and fails. */
      async function* failing(): AsyncGenerator<Uint8Array> {
        yield bytes(input.before);
        throw error;
      }

      await expect(unpacked(failing())).rejects.toBe(error);
    });
  });
}
