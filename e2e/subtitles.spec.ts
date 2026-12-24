// Track 1 from an SRT file picked with a video, on the production build with the
// real engine under the production headers: its sync, style and place, and what
// the user is told about the files.
import type { Locator, Page } from "@playwright/test";

import { textFile } from "./fixtures/file-dialog.ts";
import { loggedError } from "./fixtures/logged.ts";
import { openVideo, slider, videoTime } from "./fixtures/player.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(({ isMobile }) => isMobile, "The mobile UI has no player yet.");

/** A Cue of a test: its start and end in seconds, under ten, and its text. */
type TestCue = readonly [start: number, end: number, text: string];

/** A time under ten seconds as SRT writes it. */
const timestamp = (seconds: number) =>
  `00:00:0${seconds.toFixed(3).replace(".", ",")}`;

/** An SRT text of these Cues. */
const srt = (...cues: readonly TestCue[]) =>
  cues
    .map(
      ([start, end, text], at) =>
        `${at + 1}\n${timestamp(start)} --> ${timestamp(end)}\n${text}\n`,
    )
    .join("\n");

/** The Cues on the screen, one element for each. */
const cuesOnScreen = (page: Page) => page.getByTestId("subtitles").locator("p");

/** The Cues for the clip of 5 s; the first and the last lie at its ends. */
const SYNCED: readonly TestCue[] = [
  [0, 0.6, "One"],
  [1, 1.8, "Two"],
  [2, 3, "Three"],
  [3, 4.2, "Four"],
  [3.5, 4.2, "Five"],
  [4.5, 6, "Six"],
];

/** The texts of the Cues that are active at `seconds`, read off the list. */
const expectedAt = (seconds: number) =>
  SYNCED.filter(([start, end]) => start <= seconds && seconds < end).map(
    ([, , text]) => text,
  );

/**
 * The text on the screen is that of the engine's last report, which may be a
 * frame or a few older than the video time read with it. So near the start or
 * the end of a Cue the screen may still show what was right this much earlier.
 */
const LAG_SECONDS = 0.1;

/** What the screen showed at one time of the video. */
interface Shown {
  readonly time: number;
  readonly texts: string[];
}

/**
 * Reads the video time and the Cues on the screen, both at once, on every frame
 * until the video ends.
 */
const watchToTheEnd = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Shown[]>((resolve) => {
        const video = document.querySelector("video")!;
        const shown: Shown[] = [];
        const look = () => {
          const cues = document.querySelectorAll("[data-testid=subtitles] p");
          shown.push({
            time: video.currentTime,
            texts: [...cues].map((cue) => cue.textContent.trim()),
          });
          if (video.ended) resolve(shown);
          else requestAnimationFrame(look);
        };
        look();
      }),
  );

test("shows the Cues of an SRT file of the video's name in sync, during playback and after seeks", async ({
  page,
}) => {
  await openVideo(
    page,
    "timecode.mp4",
    textFile("TIMECODE.SRT", srt(...SYNCED)),
  );
  await expect(cuesOnScreen(page)).toHaveText(["One"]);

  const watching = watchToTheEnd(page);
  await page.keyboard.press("Space");
  const shown = await watching;

  const outOfSync = shown.filter(({ time, texts }) =>
    [time, time - LAG_SECONDS].every(
      (at) => texts.join() !== expectedAt(at).join(),
    ),
  );
  expect(outOfSync).toEqual([]);
  // Every Cue was seen to come, so the video was not watched with no text.
  const texts = shown.map((look) => look.texts.join(" "));
  expect(texts.filter((text, at) => text !== texts[at - 1])).toEqual([
    "One",
    "",
    "Two",
    "",
    "Three",
    "Four",
    "Four Five",
    "",
    "Six",
  ]);

  for (const [seek, time, cues] of [
    [() => slider(page).fill("2500"), 2.5, ["Three"]],
    [() => page.keyboard.press("Control+ArrowRight"), 5, ["Six"]],
    [() => page.keyboard.press("Control+ArrowLeft"), 0, ["One"]],
    [() => slider(page).fill("3700"), 3.7, ["Four", "Five"]],
  ] as const) {
    await seek();
    await expect(page.locator("video")).toHaveJSProperty("currentTime", time);
    await expect(cuesOnScreen(page)).toHaveText([...cues]);
  }
});

test("shows italic, bold, underline and colour, white by default", async ({
  page,
}) => {
  const text =
    'plain <i>slanted</i> <b>heavy</b> <u>lined</u> <font color="#00ff00">green</font>';
  await openVideo(
    page,
    "timecode.mp4",
    textFile("timecode.srt", srt([0, 6, text])),
  );
  await expect(cuesOnScreen(page)).toHaveText(
    "plain slanted heavy lined green",
  );

  const white = "rgb(255, 255, 255)";
  for (const [word, style, weight, line, colour] of [
    ["plain", "normal", "400", "none", white],
    ["slanted", "italic", "400", "none", white],
    ["heavy", "normal", "700", "none", white],
    ["lined", "normal", "400", "underline", white],
    ["green", "normal", "400", "none", "rgb(0, 255, 0)"],
  ] as const) {
    const run = cuesOnScreen(page).getByText(word, { exact: true });
    await expect(run).toHaveCSS("font-style", style);
    await expect(run).toHaveCSS("font-weight", weight);
    await expect(run).toHaveCSS("text-decoration-line", line);
    await expect(run).toHaveCSS("color", colour);
  }
});

/** Where an element is in the window. */
async function boxOf(element: Locator) {
  const box = await element.boundingBox();
  if (!box) throw new Error("The element is not on the page.");
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}

test("keeps the text in the picture, above the panel while that is shown", async ({
  page,
}) => {
  await openVideo(
    page,
    "timecode.mp4",
    textFile("timecode.srt", srt([0, 6, "Hello"])),
  );
  // The window has the 16:9 of the clip, so the picture is the whole <video>.
  const picture = await boxOf(page.locator("video"));
  // The time slider stands in the panel itself.
  const panel = await boxOf(slider(page).locator(".."));
  const text = () => boxOf(cuesOnScreen(page));

  await expect
    .poll(async () => (await text()).bottom)
    .toBeLessThanOrEqual(panel.y);
  const above = await text();
  expect(above.x).toBeGreaterThanOrEqual(picture.x);
  expect(above.right).toBeLessThanOrEqual(picture.right);
  expect(above.y).toBeGreaterThanOrEqual(picture.y);

  // Half speed, so that the video outlasts the time after which the panel goes.
  await page.keyboard.press("BracketLeft");
  await page.keyboard.press("BracketLeft");
  await page.keyboard.press("Space");
  await expect(slider(page)).toHaveCount(0);

  // Down to 5 % of the picture above its bottom edge, where the panel was.
  await expect
    .poll(async () => (await text()).bottom)
    .toBeCloseTo(picture.bottom - picture.height * 0.05, 0);
  expect((await text()).bottom).toBeGreaterThan(panel.y);
  await expect(page.locator("video")).toHaveJSProperty("paused", false);
});

test("shows the SRT file equal in case of two and names the other as ignored", async ({
  page,
}) => {
  // The other is the first by name and the first picked.
  await openVideo(
    page,
    "timecode.mp4",
    textFile("TIMECODE.srt", srt([0, 6, "Another case"])),
    textFile("timecode.srt", srt([0, 6, "The same case"])),
  );

  await expect(cuesOnScreen(page)).toHaveText(["The same case"]);
  await expect(page.getByRole("status")).toContainText(
    "This picked file was ignored: TIMECODE.srt",
  );
});

test("opens and plays the video of an SRT file without a single Cue, and says so", async ({
  page,
  guard,
}) => {
  // The app logs it as an error.
  guard.allow(loggedError("sub.unparsable", /\(/));
  const broken = "1\n00:00:00 --> 00:00:01\nNo milliseconds\n";
  await openVideo(page, "timecode.mp4", textFile("timecode.srt", broken));

  await expect(page.getByRole("alert")).toContainText(
    "No subtitles could be read from “timecode.srt”. Check that it is an SRT file and is not damaged.",
  );
  await page.keyboard.press("Space");
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0.5);
  await expect(cuesOnScreen(page)).toHaveCount(0);
});

test("shows the good Cues of a partly broken SRT file and warns about the rest", async ({
  page,
}) => {
  // The broken timing lines are lines 6 and 14, with a good Cue between them.
  const partly = [
    srt([0, 6, "Good"]),
    "2\n00:00:01 --> 00:00:02\nNo milliseconds\n",
    srt([0, 6, "Good too"]),
    "4\n00:00:01,000 -> 00:00:02,000\nOne dash\n",
  ].join("\n");

  await openVideo(page, "timecode.mp4", textFile("timecode.srt", partly));

  await expect(page.getByRole("status")).toContainText(
    "2 broken blocks of “timecode.srt” were skipped, the first at line 6.",
  );
  await expect(cuesOnScreen(page)).toHaveText(["Good", "Good too"]);
});

test("reads an SRT file in windows-1252 without a byte order mark", async ({
  page,
}) => {
  const text = "Ça va très bien, señor";
  // One byte for each of these letters, which is no valid UTF-8.
  const content = Buffer.from(srt([0, 6, text]), "latin1");

  await openVideo(page, "timecode.mp4", { name: "timecode.srt", content });

  await expect(cuesOnScreen(page)).toHaveText([text]);
});
