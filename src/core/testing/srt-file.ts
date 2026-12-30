// The subtitle file that the tests about a video with subtitles pick.
import { FakePickedFile } from "./fake-picked-file.ts";

/** Two Cues: "Hello" from 1 s to 2 s and "World" from 3 s to 4 s. */
export const TWO_CUES = `1
00:00:01,000 --> 00:00:02,000
Hello

2
00:00:03,000 --> 00:00:04,000
World
`;

/**
 * The bytes of `text` in UTF-8. core has no TextEncoder, but the language gives
 * the same bytes as the percent escapes of a URI component.
 */
const utf8 = (text: string) =>
  Uint8Array.from(
    encodeURIComponent(text).matchAll(/%([0-9A-F]{2})|./g),
    ([plain, hex]) => (hex ? parseInt(hex, 16) : plain.charCodeAt(0)),
  );

/** The bytes of a subtitle file holding `text` in UTF-8. */
export const srtBytes = (text = TWO_CUES) => utf8(text);

/** A picked subtitle file holding `text` in UTF-8. */
export const srtFile = (name: string, text = TWO_CUES) =>
  new FakePickedFile(name, srtBytes(text));

/**
 * One holding `text`, whose characters are at most U+00FF, with a byte for each:
 * windows-1252, as long as none is from U+0080 to U+009F.
 */
export const singleByteFile = (name: string, text: string) =>
  new FakePickedFile(
    name,
    Uint8Array.from(text, (character) => character.charCodeAt(0)),
  );
