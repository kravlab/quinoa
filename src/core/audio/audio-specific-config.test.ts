import { describe, expect, it } from "vitest";
import { audioSpecificConfig } from "./audio-specific-config.ts";

/** The bytes of a text of bits, whose spaces only part the fields. */
const bits = (text: string) =>
  Uint8Array.from(text.replaceAll(" ", "").match(/.{1,8}/g) ?? [], (byte) =>
    parseInt(byte.padEnd(8, "0"), 2),
  );

describe("AudioSpecificConfig", () => {
  it("tells the audio object type and the channels", () => {
    // Type 2 (AAC-LC), 48000 Hz, channel configuration 2.
    expect(audioSpecificConfig(bits("00010 0011 0010 000"))).toEqual({
      objectType: 2,
      channels: 2,
    });
  });

  it.each([
    // The type 31 says that the type is 32 more than the next 6 bits.
    ["a type above 31", "11111 001010 0011 0010", 42, 2],
    // The index 15 says that the next 24 bits are the sample rate.
    [
      "a sample rate of its own",
      "00010 1111 000000001011101110000000 0001",
      2,
      1,
    ],
    ["HE-AAC", "00101 0110 0010 0011 00010", 5, 2],
  ])("is read with %s", (_what, text, objectType, channels) => {
    expect(audioSpecificConfig(bits(text))).toEqual({ objectType, channels });
  });

  it.each([
    [0, null],
    [6, 6],
    [7, 8],
    [8, null],
    [11, 7],
    [12, 8],
    [13, 24],
    [14, 8],
    [15, null],
  ])("has for the channel configuration %i %j channels", (told, channels) => {
    const text = `00010 0011 ${told.toString(2).padStart(4, "0")}`;
    expect(audioSpecificConfig(bits(text))).toEqual({
      objectType: 2,
      channels,
    });
  });

  it.each([[""], ["00010 001"], ["00010 1111 00000000"]])(
    "tells nothing when it is cut off after the bits '%s'",
    (text) => {
      expect(audioSpecificConfig(bits(text))).toBeNull();
    },
  );
});
