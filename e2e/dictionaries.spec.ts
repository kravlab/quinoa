// Importing dictionaries on the production build, with the real dictionary Worker
// and its pool under the production headers (DICT-4, DICT-8, STORE-19).
import {
  addButton,
  clickWord,
  COMPRESSED,
  dictionaryWorker,
  enabledButton,
  fixtureFiles,
  htmlDictionaryFiles,
  hunspellPair,
  importDictionaries,
  openSettings,
  openWithText,
  otherNotices,
  PLAIN,
  row,
  rows,
} from "./fixtures/dictionaries.ts";
import { textFile } from "./fixtures/file-dialog.ts";
import { loggedError } from "./fixtures/logged.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(({ isMobile }) => isMobile, "The mobile UI has no player yet.");

test("imports the picked dictionaries, which are still there after a reload", async ({
  page,
}) => {
  const dialog = await openSettings(page);
  await dialog.willPick(
    ...fixtureFiles("plain"),
    ...fixtureFiles("compressed"),
    textFile("notes.txt"),
  );

  await addButton(page).click();

  await expect(
    page.getByText("This picked file was ignored: notes.txt", { exact: true }),
  ).toBeVisible();
  // The booknames, which only a finished import knows.
  await expect(row(page, PLAIN)).toBeVisible();
  await expect(row(page, COMPRESSED)).toBeVisible();
  await expect(rows(page)).toHaveCount(2);

  // Loads the app again in the same page.
  await openWithText(page);

  const again = await clickWord(page, "panic");
  await expect(again.getByRole("tab")).toHaveText([PLAIN, COMPRESSED]);
});

test("imports a dictionary without word forms beside damaged Hunspell files, and says so on its row after a reload too", async ({
  page,
}) => {
  const bookname = "Quinoa test: no forms";
  const dialog = await openSettings(page);
  // There is no such encoding (DICT-24).
  const files = [
    ...htmlDictionaryFiles(bookname, { panic: "<p>A sudden fear.</p>" }),
    ...hunspellPair(["SET no-such-encoding"], ["panic"]),
  ];
  await importDictionaries(page, dialog, files, bookname);
  const notice = page.getByRole("status").filter({
    hasText: `“${bookname}” was imported without word forms: the Hunspell files are damaged.`,
  });
  await expect(notice).toBeVisible();
  const note = row(page, bookname).getByText("Imported without word forms", {
    exact: true,
  });
  await expect(note).toBeVisible();

  // Only the pop-up of a page with no enabled dictionary leads to the settings.
  await enabledButton(page, bookname).click();
  await expect(enabledButton(page, bookname)).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await openWithText(page);

  const none = await clickWord(page, "panic");
  await none.getByRole("button", { name: "Dictionary settings" }).click();
  await expect(note).toBeVisible();
  // The row alone says it at a later visit (ERR-20).
  await expect(otherNotices(page)).toHaveCount(0);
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
    ...fixtureFiles("wrong-wordcount"),
    ...fixtureFiles("compressed"),
  );

  await addButton(page).click();

  // Its .ifo was read, so the failure has the bookname.
  const broken = row(page, PLAIN);
  await expect(
    broken.getByText("Import failed: the files are damaged", { exact: true }),
  ).toBeVisible();
  const notice = page.getByRole("alert").filter({
    hasText:
      "“Quinoa fixture: plain text” was not imported: its files are damaged.",
  });
  await expect(notice).toBeVisible();
  await expect(row(page, COMPRESSED)).toBeVisible();

  await broken.getByRole("button", { name: "Dismiss" }).click();

  await expect(broken).toBeHidden();
  await expect(notice).toBeHidden();

  await openWithText(page);

  const again = await clickWord(page, "panic");
  await expect(again.getByRole("tab")).toHaveText([COMPRESSED]);
});

test("imports an incomplete dictionary once all of its files are picked again", async ({
  page,
  guard,
}) => {
  // Without a cause, the URL of the script comes next.
  guard.allow(loggedError("dict.import-failed", /\(http/));
  const dialog = await openSettings(page);
  await dialog.willPick(...fixtureFiles("missing-dict"));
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
    ...fixtureFiles("plain").map(({ name, content }) => ({
      name: name.replace("plain", "missing-dict"),
      content,
    })),
  );
  await incomplete.getByRole("button", { name: "Pick files again" }).click();

  await expect(row(page, PLAIN)).toBeVisible();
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
  await dialog.willPick(...fixtureFiles("compressed"));
  await addButton(page).click();
  await expect(row(page, COMPRESSED)).toBeVisible();
  const second = await context.newPage();
  // Holds the Worker back until the pop-up is open.
  let releaseWorkerScript = () => {};
  const popUpOpen = new Promise<void>(
    (resolve) => (releaseWorkerScript = resolve),
  );
  await second.route("**/assets/dictionary-worker-*.js", async (route) => {
    await popUpOpen;
    await route.fallback();
  });
  await openWithText(second, { video: "h264-aac" });
  const panic = await clickWord(second, "panic");
  // Nobody knows yet whether there are dictionaries.
  await expect(panic.getByText("Looking up…", { exact: true })).toBeVisible();

  releaseWorkerScript();

  await expect(
    panic
      .getByRole("alert")
      .getByText(
        "Dictionaries are unavailable: their storage cannot be opened. Close other Quinoa windows, then reload the page.",
        { exact: true },
      ),
  ).toBeVisible();

  await dialog.willPick(...fixtureFiles("plain"));
  await addButton(page).click();

  await expect(row(page, PLAIN)).toBeVisible();
});

test("tells of an uncaught error in the dictionary Worker, with its stack in the log", async ({
  page,
  guard,
}) => {
  const dialog = await openSettings(page);
  await dialog.willPick(...fixtureFiles("plain"));
  await addButton(page).click();
  // The Worker has started for certain once it has imported something.
  await expect(row(page, PLAIN)).toBeVisible();

  await dictionaryWorker(page).evaluate(() => {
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
  await dialog.willPick(...fixtureFiles("compressed"));
  await addButton(page).click();
  await expect(row(page, COMPRESSED)).toBeVisible();
});
