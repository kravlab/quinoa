// Importing dictionaries on the production build, with the real dictionary Worker
// and its pool under the production headers (DICT-4, DICT-8, STORE-19).
import { readdirSync, readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

import { textFile, type TestFile } from "./fixtures/file-dialog.ts";
import { loggedError } from "./fixtures/logged.ts";
import { openVideo } from "./fixtures/player.ts";
import { srt } from "./fixtures/subtitle-text.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(({ isMobile }) => isMobile, "The mobile UI has no player yet.");

const fixtures = new URL("../tests/fixtures/stardict/", import.meta.url);

/** The files of one StarDict fixture (QA-25). */
function dictionaryFiles(name: string): TestFile[] {
  return readdirSync(fixtures)
    .filter((file) => file.startsWith(`${name}.`))
    .map((file) => ({
      name: file,
      content: readFileSync(new URL(file, fixtures)),
    }));
}

/** The dictionary settings. */
const settings = (page: Page) =>
  page.getByRole("region", { name: "Dictionaries" });

/** The rows of all dictionaries in the settings. */
const rows = (page: Page) => settings(page).getByRole("listitem");

/** The row of the dictionary with exactly this name. */
const row = (page: Page, name: string) =>
  settings(page).getByRole("group", { name, exact: true });

/** The button that picks new dictionaries. */
const addButton = (page: Page) =>
  settings(page).getByRole("button", { name: "Add dictionaries" });

/** Clicks a Word of the text that `openSettings` opens the video with. */
const clickWord = (page: Page) =>
  page.getByTestId("track-1").getByText("panic", { exact: true }).click();

/**
 * Loads the app and opens the dictionary settings from the pop-up of a Word,
 * the only way to them so far. Pages that are open together need a `video` each:
 * they share the files the replaced dialog writes.
 */
async function openSettings(page: Page, video = "timecode") {
  const dialog = await openVideo(
    page,
    `${video}.mp4`,
    textFile(`${video}.srt`, srt([0, 6, "Do not panic"])),
  );
  await clickWord(page);
  await page.getByRole("button", { name: "Connect a dictionary" }).click();
  await expect(settings(page)).toBeVisible();
  return dialog;
}

test("imports the picked dictionaries, which are still there after a reload", async ({
  page,
}) => {
  const dialog = await openSettings(page);
  await dialog.willPick(
    ...dictionaryFiles("plain"),
    ...dictionaryFiles("compressed"),
    textFile("notes.txt"),
  );

  await addButton(page).click();

  await expect(
    page.getByText("This picked file was ignored: notes.txt", { exact: true }),
  ).toBeVisible();
  // The booknames, which only a finished import knows.
  const imported = async () => {
    await expect(row(page, "Quinoa fixture: plain text")).toBeVisible();
    await expect(row(page, "Quinoa fixture: compressed")).toBeVisible();
    await expect(rows(page)).toHaveCount(2);
  };
  await imported();

  // Loads the app again in the same page.
  await openSettings(page);

  await imported();
});

test("imports a dictionary beside a broken one, whose failure can be dismissed", async ({
  page,
  guard,
}) => {
  guard.allow(
    loggedError(
      "dict.import-failed",
      /ImportFailure: The dictionary was not imported \(damaged\): The \.idx has 50 entries, not 51\./,
    ),
  );
  const dialog = await openSettings(page);
  await dialog.willPick(
    ...dictionaryFiles("wrong-wordcount"),
    ...dictionaryFiles("compressed"),
  );

  await addButton(page).click();

  // Its .ifo was read, so the failure has the bookname.
  const broken = row(page, "Quinoa fixture: plain text");
  await expect(
    broken.getByText("Import failed: the files are damaged", { exact: true }),
  ).toBeVisible();
  const notice = page.getByRole("alert").filter({
    hasText:
      "“Quinoa fixture: plain text” was not imported: its files are damaged.",
  });
  await expect(notice).toBeVisible();
  await expect(row(page, "Quinoa fixture: compressed")).toBeVisible();

  await broken.getByRole("button", { name: "Dismiss" }).click();

  await expect(broken).toBeHidden();
  await expect(notice).toBeHidden();

  await openSettings(page);

  await expect(row(page, "Quinoa fixture: compressed")).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
});

test("imports an incomplete dictionary once all of its files are picked again", async ({
  page,
  guard,
}) => {
  // Without a cause, the URL of the script comes next.
  guard.allow(loggedError("dict.import-failed", /\(http/));
  const dialog = await openSettings(page);
  await dialog.willPick(...dictionaryFiles("missing-dict"));
  await addButton(page).click();
  const incomplete = row(page, "missing-dict");
  await expect(
    incomplete.getByText("Import failed: some of the files are missing", {
      exact: true,
    }),
  ).toBeVisible();
  const notice = page.getByRole("alert").filter({ hasText: "“missing-dict”" });
  await expect(notice).toBeVisible();

  // The fixture is `plain` without its .dict.
  await dialog.willPick(
    ...dictionaryFiles("plain").map(({ name, content }) => ({
      name: name.replace("plain", "missing-dict"),
      content,
    })),
  );
  await incomplete.getByRole("button", { name: "Pick files again" }).click();

  await expect(row(page, "Quinoa fixture: plain text")).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await expect(notice).toBeHidden();
});

test("tells in a second page that dictionaries are unavailable, and goes on in the first", async ({
  page,
  context,
  guard,
}) => {
  guard.allow(loggedError("dict.unavailable", /NoModificationAllowedError: /));
  const dialog = await openSettings(page);
  // An import ends only with the pool open, so the first page has it by then.
  await dialog.willPick(...dictionaryFiles("compressed"));
  await addButton(page).click();
  await expect(row(page, "Quinoa fixture: compressed")).toBeVisible();
  const second = await context.newPage();
  // The pop-up leads to the settings only until the pool is known not to open.
  let releaseWorkerScript = () => {};
  const settingsOpen = new Promise<void>(
    (resolve) => (releaseWorkerScript = resolve),
  );
  await second.route("**/assets/dictionary-worker-*.js", async (route) => {
    await settingsOpen;
    await route.fallback();
  });
  await openSettings(second, "h264-aac");
  await expect(addButton(second)).toBeVisible();

  releaseWorkerScript();

  const text =
    "Dictionaries are unavailable: their storage cannot be opened. Close other Quinoa windows, then reload the page.";
  await expect(
    settings(second).getByRole("alert").getByText(text, { exact: true }),
  ).toBeVisible();
  await expect(addButton(second)).toBeHidden();
  await clickWord(second);
  await expect(
    second
      .getByRole("dialog", { name: "panic", exact: true })
      .getByRole("alert")
      .getByText(text, { exact: true }),
  ).toBeVisible();

  await dialog.willPick(...dictionaryFiles("plain"));
  await addButton(page).click();

  await expect(row(page, "Quinoa fixture: plain text")).toBeVisible();
});

test("tells of an uncaught error in the dictionary Worker, with its stack in the log", async ({
  page,
  guard,
}) => {
  const dialog = await openSettings(page);
  await dialog.willPick(...dictionaryFiles("plain"));
  await addButton(page).click();
  // The Worker has started for certain once it has imported something.
  await expect(row(page, "Quinoa fixture: plain text")).toBeVisible();
  const worker = page
    .workers()
    .find((one) => one.url().includes("/dictionary-worker-"));
  if (!worker) throw new Error("The page has no dictionary Worker.");

  await worker.evaluate(() => {
    setTimeout(function plantedInTheWorker() {
      throw new Error("planted");
    });
  });

  await expect(
    page.getByRole("alert").getByText("Something went wrong.", { exact: true }),
  ).toBeVisible();
  // One entry, whose stack names the function that only the Worker has.
  const logged = loggedError(
    "app.unexpected-error",
    /Error: planted\n\s+at plantedInTheWorker /,
  );
  await expect
    .poll(() => guard.problems())
    .toEqual([expect.stringMatching(logged)]);
  guard.allow(logged);

  // The Worker goes on.
  await dialog.willPick(...dictionaryFiles("compressed"));
  await addButton(page).click();
  await expect(row(page, "Quinoa fixture: compressed")).toBeVisible();
});
