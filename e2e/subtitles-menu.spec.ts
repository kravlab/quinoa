// The Subtitles menu, Track 2 and the Subtitle encodings, on the production
// build with the real engine and detector: a few whole paths through them.
import type { Page } from "@playwright/test";

import { textFile } from "./fixtures/file-dialog.ts";
import { loggedError } from "./fixtures/logged.ts";
import { openVideo } from "./fixtures/player.ts";
import { boxOf, srt } from "./fixtures/subtitle-text.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(({ isMobile }) => isMobile, "The mobile UI has no player yet.");

/** The row of one track in the open Subtitles menu. */
const trackRow = (page: Page, track: 1 | 2) =>
  page
    .getByRole("dialog", { name: "Subtitles" })
    .getByRole("group", { name: `Track ${track}`, exact: true });

/** The button with exactly this name in the row of one track. */
const rowButton = (page: Page, track: 1 | 2, name: string) =>
  trackRow(page, track).getByRole("button", { name, exact: true });

/** The Cues of one track on the screen, one element for each. */
const cuesOf = (page: Page, track: 1 | 2) =>
  page.getByTestId(`track-${track}`).locator("p");

/** Opens the Subtitles menu with its button of the control panel. */
const openMenu = (page: Page) =>
  page.getByRole("button", { name: "Subtitles", exact: true }).click();

/** The button of the Encoding item of a track, named after its encoding. */
const encodingButton = (page: Page, track: 1 | 2) =>
  trackRow(page, track).getByRole("button", { name: /^Encoding: / });

/** The open list of the Encoding item of a track. */
const encodingList = (page: Page, track: 1 | 2) =>
  trackRow(page, track).getByRole("menu", { name: "Encoding" });

/** Chooses the item with this name in the open list of a track. */
const choose = (page: Page, track: 1 | 2, name: string) =>
  encodingList(page, track)
    .getByRole("menuitemradio", { name, exact: true })
    .click();

/** A file of one Cue that lasts the whole clip. */
const oneCue = (name: string, text: string) =>
  textFile(name, srt([0, 6, text]));

/**
 * Opens the video with a file of its name as Track 1, then picks another file
 * for Track 2 in the Subtitles menu, which stays open.
 */
async function openBothTracks(page: Page) {
  const dialog = await openVideo(
    page,
    "timecode.mp4",
    oneCue("timecode.srt", "Bottom text"),
  );
  await openMenu(page);
  await dialog.willPick(oneCue("second.srt", "Top text"));
  await rowButton(page, 2, "Pick file").click();
  await expect(cuesOf(page, 2)).toHaveText(["Top text"]);
  return dialog;
}

test("shows the file picked for Track 2 above Track 1, replaces and unloads it", async ({
  page,
}) => {
  const dialog = await openBothTracks(page);

  expect(await dialog.calls()).toEqual([
    { multiple: true },
    { multiple: false },
  ]);
  await expect(cuesOf(page, 1)).toHaveText(["Bottom text"]);
  // The window has the 16:9 of the clip, so the picture is the whole <video>.
  const picture = await boxOf(page.locator("video"));
  const middle = picture.y + picture.height / 2;
  expect((await boxOf(cuesOf(page, 1))).y).toBeGreaterThan(middle);
  expect((await boxOf(cuesOf(page, 2))).bottom).toBeLessThan(middle);

  await dialog.willPick(oneCue("third.srt", "Other top text"));
  await rowButton(page, 2, "Pick file").click();
  await expect(cuesOf(page, 2)).toHaveText(["Other top text"]);

  await rowButton(page, 2, "Unload").click();
  await expect(page.getByTestId("track-2")).toHaveCount(0);
  await expect(trackRow(page, 2).getByRole("button")).toHaveText(["Pick file"]);
  await expect(cuesOf(page, 1)).toHaveText(["Bottom text"]);
});

test("hides and shows each track with its own key, 1 and 2", async ({
  page,
}) => {
  await openBothTracks(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Subtitles" })).toHaveCount(0);

  for (const [key, track1, track2] of [
    ["Digit1", [], ["Top text"]],
    ["Digit2", [], []],
    ["Digit1", ["Bottom text"], []],
    ["Digit2", ["Bottom text"], ["Top text"]],
  ] as const) {
    await page.keyboard.press(key);
    await expect(cuesOf(page, 1)).toHaveText([...track1]);
    await expect(cuesOf(page, 2)).toHaveText([...track2]);
  }
});

test("reads a track that the detector gets wrong again in the chosen encoding", async ({
  page,
}) => {
  // One Cue whose text is "СТОЙ!" in KOI8-R, one byte for each of С, Т, О, Й,
  // ! and the line end. The detector takes them for the Greek of ISO-8859-7.
  const content = Buffer.concat([
    Buffer.from("1\n00:00:00,000 --> 00:00:06,000\n"),
    Buffer.from([0xf3, 0xf4, 0xef, 0xea, 0x21, 0x0a]),
  ]);
  const dialog = await openVideo(page, "timecode.mp4", {
    name: "timecode.srt",
    content,
  });
  await expect(cuesOf(page, 1)).toHaveText(["στοκ!"]);
  await openMenu(page);
  await expect(encodingButton(page, 1)).toHaveText(
    "Encoding: Auto (ISO-8859-7)",
  );

  await encodingButton(page, 1).click();
  await choose(page, 1, "KOI8-R");
  await expect(cuesOf(page, 1)).toHaveText(["СТОЙ!"]);
  await expect(encodingButton(page, 1)).toHaveText("Encoding: KOI8-R");

  await encodingButton(page, 1).click();
  await choose(page, 1, "Auto");
  await expect(cuesOf(page, 1)).toHaveText(["στοκ!"]);
  await expect(encodingButton(page, 1)).toHaveText(
    "Encoding: Auto (ISO-8859-7)",
  );
  // The bytes were kept: the one dialog is that of opening the video.
  expect(await dialog.calls()).toEqual([{ multiple: true }]);
});

test("opens a track's Encoding list from the Notice of a wrong encoding", async ({
  page,
}) => {
  const text = "Ça va très bien, señor";
  const dialog = await openVideo(
    page,
    "timecode.mp4",
    oneCue("timecode.srt", "Bottom text"),
  );
  await openMenu(page);
  // One byte for each of these letters, which is no valid UTF-8.
  await dialog.willPick({
    name: "second.srt",
    content: Buffer.from(srt([0, 6, text]), "latin1"),
  });
  await rowButton(page, 2, "Pick file").click();
  await expect(cuesOf(page, 2)).toHaveText([text]);

  // The wrong choice that puts U+FFFD into the text.
  await encodingButton(page, 2).click();
  await choose(page, 2, "UTF-8");
  await expect(cuesOf(page, 2)).toHaveText([
    "\ufffda va tr\ufffds bien, se\ufffdor",
  ]);
  const warning =
    "“second.srt” in Track 2 may have been read in the wrong encoding.";
  const mark = trackRow(page, 2).getByRole("listitem");
  await expect(mark).toContainText(warning);
  const notice = page.getByRole("status");
  await expect(notice).toContainText(warning);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Subtitles" })).toHaveCount(0);

  await notice.getByRole("button", { name: "Change encoding" }).click();
  await expect(encodingList(page, 2)).toBeVisible();
  await expect(encodingList(page, 1)).toHaveCount(0);
  // Running its action closes the Notice; the mark stays with its cause.
  await expect(notice).toHaveCount(0);
  await expect(mark).toContainText(warning);

  await choose(page, 2, "windows-1252");
  await expect(cuesOf(page, 2)).toHaveText([text]);
  await expect(mark).toHaveCount(0);
  await expect(notice).toHaveCount(0);
});

test("keeps Track 2 below a Notice while it is shown", async ({
  page,
  guard,
}) => {
  // The app logs it as an error.
  guard.allow(loggedError("sub.format-not-recognized", /\(/));
  const dialog = await openBothTracks(page);
  const top = async () => (await boxOf(cuesOf(page, 2))).y;
  const before = await top();

  // An error Notice, which stays until it is closed.
  await dialog.willPick(textFile("notes.txt"));
  await rowButton(page, 1, "Pick file").click();
  const notice = page.getByRole("alert");
  await expect(notice).toContainText("“notes.txt” cannot be loaded");
  const { bottom } = await boxOf(notice);
  expect(before).toBeLessThan(bottom);
  await expect.poll(top).toBeGreaterThanOrEqual(bottom);

  await notice.getByRole("button", { name: "Close" }).click();
  await expect(notice).toHaveCount(0);
  await expect.poll(top).toBe(before);
});
