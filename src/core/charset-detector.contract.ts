// What every CharsetDetector must do (QA-2). The same suite checks the platform
// implementation and the fake the unit tests use.
import { describe, expect, it } from "vitest";
import type { CharsetDetector } from "./charset-detector.ts";

/**
 * A Russian sentence in windows-1251, which puts U+0410 to U+044F at 0xC0 to
 * 0xFF.
 */
const sample = () =>
  Uint8Array.from(
    "Утром пекарня уже давно пахла свежим хлебом, и бабушка звала всех к столу.",
    (character) => {
      const code = character.charCodeAt(0);
      return code < 0x410 ? code : code - 0x350;
    },
  );

/**
 * Runs the contract against one implementation. `create` is called once per
 * test. Its `labels` are what a fake is to answer for the sample of the suite; a
 * real detector ignores them.
 */
export function describeCharsetDetectorContract(
  name: string,
  create: (labels: readonly string[]) => CharsetDetector,
): void {
  describe(`${name} as CharsetDetector`, () => {
    it("gives the labels of the encodings, the best first", () => {
      const detector = create(["windows-1251", "KOI8-R"]);

      expect(detector.detect(sample())[0]).toBe("windows-1251");
    });

    // "1", a line end, the byte 0x81 and a line end.
    it("has no idea about bytes of which nothing is known", () => {
      const bytes = new Uint8Array([0x31, 0x0a, 0x81, 0x0a]);

      expect(create([]).detect(bytes)).toEqual([]);
    });

    it("leaves the bytes as they are", () => {
      const bytes = sample();

      create(["windows-1251"]).detect(bytes);

      expect(bytes).toEqual(sample());
    });
  });
}
