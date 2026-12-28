// Importing dictionaries on the production build, with the real dictionary Worker
// and its pool under the production headers (DICT-4, DICT-8, STORE-19).
import type { Page } from "@playwright/test";

import {
  addButton,
  clickWord,
  COMPRESSED,
  dictionaryWorker,
  fixtureFiles,
  htmlDictionaryFiles,
  hunspellPair,
  importDictionaries,
  openDictionarySettings,
  openWithText,
  otherNotices,
  PLAIN,
  row,
  rows,
  showDictionarySettings,
} from "./fixtures/dictionaries.ts";
import { textFile } from "./fixtures/file-dialog.ts";
import { loggedError } from "./fixtures/logged.ts";
import { startWorker } from "./fixtures/pages.ts";
import { expect, test } from "./fixtures/test.ts";

test("imports the picked dictionaries, which are still there after a reload", async ({
  page,
}) => {
  const dialog = await openDictionarySettings(page);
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
  const dialog = await openDictionarySettings(page);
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

  await openWithText(page);

  await showDictionarySettings(page);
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
  const dialog = await openDictionarySettings(page);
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
  const dialog = await openDictionarySettings(page);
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

/**
 * Holds every file of the pool in a Worker of `page` that is not the app's, until
 * the page is closed. An owner of the pool that is a tab of the app would serve
 * the other tabs instead of keeping them out (DICT-2).
 */
async function holdPoolFiles(page: Page) {
  // A file of the build, which comes with the headers of the app. Chrome shows it
  // as text; the page that it makes of a picture breaks the CSP.
  await page.goto("/manifest.webmanifest");
  const holder = await startWorker(page);
  // The browser frees the files of a page that was closed a moment later.
  await expect(() =>
    holder.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const pool = await root.getDirectoryHandle("dictionaries");
      const files = await pool.getDirectoryHandle(".opaque");
      // The types of the page know neither of the two.
      type Held = { close(): void };
      type Holdable = { createSyncAccessHandle(): Promise<Held> };
      const listed = files as unknown as { values(): AsyncIterable<Holdable> };
      const held: Held[] = [];
      try {
        for await (const file of listed.values()) {
          held.push(await file.createSyncAccessHandle());
        }
      } catch (cause) {
        for (const handle of held) handle.close();
        throw cause;
      }
      // Kept, as a handle that nothing refers to would be freed.
      Object.assign(globalThis, { quinoaHeld: held });
    }),
  ).toPass();
}

test("tells that dictionaries are unavailable while something else holds the files of their pool", async ({
  page,
  context,
  guard,
}) => {
  const dialog = await openDictionarySettings(page);
  await importDictionaries(
    page,
    dialog,
    fixtureFiles("compressed"),
    COMPRESSED,
  );
  await page.close();
  await holdPoolFiles(await context.newPage());
  const app = await context.newPage();
  // Holds the Worker back until the pop-up is open.
  let releaseWorkerScript = () => {};
  const popUpOpen = new Promise<void>(
    (resolve) => (releaseWorkerScript = resolve),
  );
  await app.route("**/assets/dictionary-worker-*.js", async (route) => {
    await popUpOpen;
    await route.fallback();
  });
  await openWithText(app);
  const panic = await clickWord(app, "panic");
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
    // The Worker first waits 5 s for the files.
  ).toBeVisible({ timeout: 10_000 });

  const logged = loggedError(
    "dict.unavailable",
    /NoModificationAllowedError: /,
  );
  await expect
    .poll(() => guard.problems())
    .toEqual([expect.stringMatching(logged)]);
  guard.allow(logged);
});

test("tells of an uncaught error in the dictionary Worker, with its stack in the log", async ({
  page,
  guard,
}) => {
  const dialog = await openDictionarySettings(page);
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
