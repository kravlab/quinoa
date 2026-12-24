import { describe, expect, it } from "vitest";
import { describeCharsetDetectorContract } from "../core/charset-detector.contract.ts";
import { createCharsetDetector } from "./charset-detector.ts";

describeCharsetDetectorContract(
  "createCharsetDetector()",
  createCharsetDetector,
);

describe("createCharsetDetector()", () => {
  /** A Russian sentence in windows-1251, U+0410 to U+044F at 0xC0 to 0xFF. */
  const sentence = Uint8Array.from(
    "Мы шли вдоль реки, пока не стемнело, и говорили обо всём на свете.",
    (character) => {
      if (character === "ё") return 0xb8;
      const code = character.charCodeAt(0);
      return code < 0x410 ? code : code - 0x350;
    },
  );

  // Spaces up to the sentence, which is all there is to detect.
  it.each([
    { place: "at the end of", start: 256 * 1024 - 100, label: "windows-1251" },
    { place: "after", start: 256 * 1024, label: "ASCII" },
  ])(
    "gives $label for a sentence $place the first 256 KiB (SUB-2)",
    ({ start, label }) => {
      const bytes = new Uint8Array(start + sentence.length).fill(0x20);
      bytes.set(sentence, start);

      expect(createCharsetDetector().detect(bytes)[0]).toBe(label);
    },
  );
});
