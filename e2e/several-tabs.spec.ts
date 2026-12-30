// Several tabs of the app on the production build, two pages of one context, with
// their real dictionary Workers, Web Locks and storage (QA-18, DICT-2, STORE-12).
import {
  addButton,
  clickWord,
  COMPRESSED,
  enabledButton,
  fixtureFiles,
  importDictionaries,
  openDictionarySettings,
  openWithText,
  otherNotices,
  ownsPool,
  PLAIN,
  row,
  rows,
  showDictionarySettings,
  slowDictionaryFiles,
} from "./fixtures/dictionaries.ts";
import { expect, test } from "./fixtures/test.ts";

/** A Cue with a Word of the fixtures for each lookup that a test needs. */
const TEXT = "The cat and the dog";

/** What the plain and the compressed fixture say for two of its Words. */
const PLAIN_CAT = "A small animal that purrs.";
const COMPRESSED_DOG = "/dog/An animal that barks.";

test("serves a second page through the Worker of the first, which owns the pool", async ({
  page,
  context,
}) => {
  const dialog = await openDictionarySettings(page, { text: TEXT });
  await importDictionaries(page, dialog, fixtureFiles("plain"), PLAIN);
  const second = await context.newPage();

  const secondDialog = await openDictionarySettings(second, {
    text: TEXT,
    video: "h264-aac",
  });

  await expect(row(second, PLAIN)).toBeVisible();
  const cat = await clickWord(second, "cat");
  await expect(cat.getByRole("article")).toHaveText(PLAIN_CAT);
  expect(await ownsPool(page)).toBe(true);
  expect(await ownsPool(second)).toBe(false);

  await showDictionarySettings(second);
  await importDictionaries(
    second,
    secondDialog,
    fixtureFiles("compressed"),
    COMPRESSED,
  );

  const dog = await clickWord(second, "dog");
  await expect(dog.getByRole("tab")).toHaveText([PLAIN, COMPRESSED]);
  await dog.getByRole("tab", { name: COMPRESSED }).click();
  await expect(dog.getByRole("article")).toHaveText(COMPRESSED_DOG);
  await expect(otherNotices(second)).toHaveCount(0);
});

test("goes on in the other pages when the page that owns the pool is closed", async ({
  page,
  context,
}) => {
  const dialog = await openDictionarySettings(page, { text: TEXT });
  await importDictionaries(page, dialog, fixtureFiles("plain"), PLAIN);
  const second = await context.newPage();
  const secondDialog = await openDictionarySettings(second, {
    text: TEXT,
    video: "h264-aac",
  });
  await expect(row(second, PLAIN)).toBeVisible();
  expect(await ownsPool(page)).toBe(true);

  await page.close();

  // In the dictionary that the closed page has imported, which this page has
  // not searched yet.
  const cat = await clickWord(second, "cat");
  await expect(cat.getByRole("article")).toHaveText(PLAIN_CAT);
  // The second page has a new Worker now, which may still be on its way.
  await expect(async () => expect(await ownsPool(second)).toBe(true)).toPass();
  await showDictionarySettings(second);
  await importDictionaries(
    second,
    secondDialog,
    fixtureFiles("compressed"),
    COMPRESSED,
  );

  const third = await context.newPage();
  await openWithText(third, { text: TEXT });

  const dog = await clickWord(third, "dog");
  await expect(dog.getByRole("tab")).toHaveText([PLAIN, COMPRESSED]);
  await dog.getByRole("tab", { name: COMPRESSED }).click();
  await expect(dog.getByRole("article")).toHaveText(COMPRESSED_DOG);
  expect(await ownsPool(third)).toBe(false);
  await expect(otherNotices(second)).toHaveCount(0);
  await expect(otherNotices(third)).toHaveCount(0);
});

test("ends an import of the second page as done, though the owner is closed while it runs", async ({
  page,
  context,
}) => {
  const dialog = await openDictionarySettings(page, { text: TEXT });
  await importDictionaries(page, dialog, fixtureFiles("plain"), PLAIN);
  const second = await context.newPage();
  const secondDialog = await openDictionarySettings(second, {
    text: TEXT,
    video: "h264-aac",
  });
  await expect(row(second, PLAIN)).toBeVisible();
  const bookname = "Quinoa test: slow";
  await secondDialog.willPick(...slowDictionaryFiles(bookname));
  await addButton(second).click();
  // The row has the name of its files until the import is done.
  const progress = row(second, "made-up").getByRole("progressbar");
  await expect(progress).not.toHaveJSProperty("value", 0);
  expect(await ownsPool(page), "the page to close owns the pool").toBe(true);

  await page.close();

  // The premise: the import had not ended then. Once the second page owns the
  // pool, it has all that the closed one has sent, and imports it all once more,
  // which takes far longer than this look at the row.
  await expect(async () => expect(await ownsPool(second)).toBe(true)).toPass();
  expect(
    await progress.isVisible(),
    "the import had not ended when its owner was closed",
  ).toBe(true);
  // As long as the whole import again, on a loaded machine too.
  await expect(enabledButton(second, bookname)).toBeVisible({
    timeout: 20_000,
  });
  await expect(rows(second)).toHaveCount(2);
  await expect(otherNotices(second)).toHaveCount(0);
  const cat = await clickWord(second, "cat");
  await cat.getByRole("tab", { name: bookname }).click();
  await expect(cat.getByRole("article")).toHaveText("Slow to import.");
});
