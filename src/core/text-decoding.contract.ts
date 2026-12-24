// What every TextDecoding must do (QA-2). The same suite checks the platform
// implementation and the fake the unit tests use. It names only the encodings the
// fake knows: UTF-8, UTF-16LE, UTF-16BE and windows-1252.
import { describe, expect, it } from "vitest";
import type { TextDecoding } from "./text-decoding.ts";

/**
 * Runs the contract against one implementation. `create` is called once per test.
 */
export function describeTextDecodingContract(
  name: string,
  create: () => TextDecoding,
): void {
  /** A Uint8Array of these bytes. */
  const of = (...bytes: number[]) => new Uint8Array(bytes);

  describe(`${name} as TextDecoding`, () => {
    it("decodes UTF-8 beyond ASCII and outside the BMP", () => {
      const bytes = of(
        ...[0x61, 0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80],
      );

      expect(create().decode(bytes, "UTF-8")).toBe("a\u00e9\u20ac\u{1f600}");
    });

    it("leaves out the byte order mark of UTF-8, and only the first", () => {
      const marked = of(0xef, 0xbb, 0xbf, 0x61);
      const twice = of(0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf, 0x61);

      expect(create().decode(marked, "UTF-8")).toBe("a");
      expect(create().decode(twice, "UTF-8")).toBe("\ufeffa");
    });

    it("turns invalid bytes into U+FFFD and keeps the text around them", () => {
      const text = create().decode(of(0x61, 0xff, 0xc3, 0xa9, 0xe2), "UTF-8");

      expect(text).toMatch(/^a\ufffd+\u00e9\ufffd+$/);
    });

    it("gives null strictly for invalid bytes, and the text otherwise", () => {
      const decoding = create();

      expect(decoding.decodeStrictly(of(0x61, 0xff), "UTF-8")).toBeNull();
      expect(
        decoding.decodeStrictly(of(0xef, 0xbb, 0xbf, 0xc3, 0xa9), "UTF-8"),
      ).toBe("\u00e9");
    });

    it.each([
      { what: "an overlong form of two bytes", bytes: [0xc0, 0xaf] },
      { what: "an overlong form of three bytes", bytes: [0xe0, 0x80, 0xaf] },
      { what: "a surrogate", bytes: [0xed, 0xa0, 0x80] },
    ])("refuses strictly $what in UTF-8", ({ bytes }) => {
      expect(create().decodeStrictly(of(...bytes), "UTF-8")).toBeNull();
    });

    // "a", U+00E9 and U+1F600 after the byte order mark.
    it.each([
      {
        encoding: "UTF-16LE",
        bytes: [0xff, 0xfe, 0x61, 0, 0xe9, 0, 0x3d, 0xd8, 0x00, 0xde],
      },
      {
        encoding: "UTF-16BE",
        bytes: [0xfe, 0xff, 0, 0x61, 0, 0xe9, 0xd8, 0x3d, 0xde, 0x00],
      },
    ])(
      "decodes $encoding without its byte order mark",
      ({ encoding, bytes }) => {
        const marked = of(...bytes);

        expect(create().decode(marked, encoding)).toBe("a\u00e9\u{1f600}");
        expect(create().decodeStrictly(marked.subarray(2), encoding)).toBe(
          "a\u00e9\u{1f600}",
        );
      },
    );

    // "a", the invalid part and, where the input goes on, "b".
    it.each([
      {
        what: "an odd last byte",
        encoding: "UTF-16LE",
        bytes: [0x61, 0, 0x62],
        kept: /^a\ufffd+$/,
      },
      {
        what: "a lone high surrogate",
        encoding: "UTF-16LE",
        bytes: [0x61, 0, 0x3d, 0xd8, 0x62, 0],
        kept: /^a\ufffd+b$/,
      },
      {
        what: "a lone low surrogate",
        encoding: "UTF-16BE",
        bytes: [0, 0x61, 0xde, 0x00, 0, 0x62],
        kept: /^a\ufffd+b$/,
      },
    ])("finds $what invalid in $encoding", ({ encoding, bytes, kept }) => {
      const decoding = create();

      expect(decoding.decode(of(...bytes), encoding)).toMatch(kept);
      expect(decoding.decodeStrictly(of(...bytes), encoding)).toBeNull();
    });

    it("decodes windows-1252, its bytes 0x80 to 0x9F included", () => {
      const bytes = of(0x61, 0x80, 0x93, 0x94, 0x9f, 0x81, 0xe9, 0xff);
      const text = "a\u20ac\u201c\u201d\u0178\u0081\u00e9\u00ff";
      const decoding = create();

      expect(decoding.decode(bytes, "windows-1252")).toBe(text);
      expect(decoding.decodeStrictly(bytes, "windows-1252")).toBe(text);
    });

    it.each([
      { label: "utf-8", bytes: [0xc3, 0xa9] },
      { label: "Utf-8", bytes: [0xc3, 0xa9] },
      { label: "utf-16le", bytes: [0xe9, 0x00] },
      { label: "Utf-16Be", bytes: [0x00, 0xe9] },
      { label: "WINDOWS-1252", bytes: [0xe9] },
      { label: "ISO-8859-1", bytes: [0xe9] },
    ])("takes the label $label", ({ label, bytes }) => {
      expect(create().decode(of(...bytes), label)).toBe("\u00e9");
    });

    it.each([
      { label: "UTF-8", name: "utf-8" },
      { label: "Utf-16Le", name: "utf-16le" },
      { label: "UTF-16BE", name: "utf-16be" },
      { label: "Windows-1252", name: "windows-1252" },
      { label: "ISO-8859-1", name: "windows-1252" },
    ])("names $name the encoding of $label", ({ label, name }) => {
      expect(create().nameOf(label)).toBe(name);
    });

    // UTF-32 is no encoding of the Standard, and the label of a replaced one
    // is refused.
    it.each(["utf-9", "UTF-32", "ISO-2022-KR", ""])(
      'has no name for "%s"',
      (label) => {
        expect(create().nameOf(label)).toBeNull();
      },
    );

    it("throws a RangeError for a label that is not one", () => {
      const decoding = create();

      expect(() => decoding.decode(of(0x61), "utf-9")).toThrow(RangeError);
      expect(() => decoding.decodeStrictly(of(0x61), "utf-9")).toThrow(
        RangeError,
      );
    });

    it.each(["UTF-8", "UTF-16LE", "UTF-16BE", "windows-1252"])(
      "gives empty text for no bytes in %s",
      (encoding) => {
        const decoding = create();

        expect(decoding.decode(of(), encoding)).toBe("");
        expect(decoding.decodeStrictly(of(), encoding)).toBe("");
      },
    );

    it("normalizes nothing and leaves the line ends", () => {
      // "e", a combining acute accent and two CR LF.
      const bytes = of(0x65, 0xcc, 0x81, 0x0d, 0x0a, 0x0d, 0x0a);

      expect(create().decode(bytes, "UTF-8")).toBe("e\u0301\r\n\r\n");
    });
  });
}
