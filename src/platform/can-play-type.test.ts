// What each browser says about each format, pinned so that a change of it is
// noticed (QA-5). A file of its own because QA-6 has WebKit run it as well.
//
// These answers decide nothing in the app: "" covers formats that do play, such
// as video/quicktime in Chrome (OPEN-5).
import { expect, it } from "vitest";
import { inThisBrowser } from "./testing/per-browser.ts";

/**
 * A type, what Chrome says of it and what WebKit says of it. WebKit answers by
 * the GStreamer plugins of the system, not by its own build: where the answers
 * differ, they are those of the packages that `playwright install --with-deps
 * webkit` installs.
 */
const answers: [type: string, chromium: string, webkit: string][] = [
  ["video/mp4", "maybe", "maybe"],
  ["video/webm", "maybe", "maybe"],
  ["video/x-matroska", "maybe", "maybe"],
  ["video/ogg", "maybe", "maybe"],
  ["video/3gpp", "maybe", "maybe"],
  ["video/quicktime", "", "maybe"],
  ["video/x-msvideo", "", "maybe"],
  ["video/mp2t", "", ""],
  ['video/mp4; codecs="avc1.42E01E, mp4a.40.2"', "probably", "probably"],
  ['video/webm; codecs="vp9, opus"', "probably", "probably"],
  ['video/mp4; codecs="hvc1.1.6.L93.B0"', "", "probably"],
  ['video/mp4; codecs="hev1.1.6.L93.B0"', "", "probably"],
  ["", "", ""],
];

it.each(
  answers.map(
    ([type, chromium, webkit]) =>
      [type, inThisBrowser({ chromium, webkit })] as const,
  ),
)("canPlayType(%j) is %j", (type, answer) => {
  expect(document.createElement("video").canPlayType(type)).toBe(answer);
});
