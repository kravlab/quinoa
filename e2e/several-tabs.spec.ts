// Several tabs of the app on the production build, two pages of one context, with
// their real dictionary Workers, Web Locks and storage (QA-18, DICT-2, STORE-12).
import type { Page } from "@playwright/test";

import { tabNames } from "../src/platform/worker/pool-tabs.ts";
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
  openDictionarySettings,
  openWithText,
  otherNotices,
  PLAIN,
  row,
  rows,
  showDictionarySettings,
} from "./fixtures/dictionaries.ts";
import { expect, test } from "./fixtures/test.ts";

/** A Cue with a Word of the fixtures for each lookup that a test needs. */
const TEXT = "The cat and the dog";

/** What the plain and the compressed fixture say for two of its Words. */
const PLAIN_CAT = "A small animal that purrs.";
const COMPRESSED_DOG = "/dog/An animal that barks.";

/** The lock that the Worker of the app's pool owner holds (DICT-2). */
const OWNER_LOCK = tabNames("quinoa-dictionaries").ownerLock;

/**
 * Whether the dictionary Worker of `page` owns the pool. The browser's own list
 * of locks says who holds it: the Worker takes a lock of its own for a moment to
 * learn which holder it is itself.
 */
const ownsPool = (page: Page) =>
  dictionaryWorker(page).evaluate(async (ownerLock) => {
    const probe = crypto.randomUUID();
    return navigator.locks.request(probe, async () => {
      const { held = [] } = await navigator.locks.query();
      const self = held.find(({ name }) => name === probe)?.clientId;
      return held.some(
        ({ name, clientId }) => name === ownerLock && clientId === self,
      );
    });
  }, OWNER_LOCK);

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

/**
 * Lets the next import in the Worker of `page` get no further than its first
 * pause, which the making of word forms takes to let other messages in: the
 * pause waits for a message that is not sent. Gives a function that resolves
 * once an import is held there.
 */
async function holdNextImport(page: Page) {
  const worker = dictionaryWorker(page);
  type Scope = { quinoaImportHeld: Promise<void> };
  await worker.evaluate(() => {
    (globalThis as unknown as Scope).quinoaImportHeld = new Promise(
      (resolve) => {
        MessagePort.prototype.postMessage = () => resolve();
      },
    );
  });
  return () =>
    worker.evaluate(() => (globalThis as unknown as Scope).quinoaImportHeld);
}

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
  const held = await holdNextImport(page);
  const bookname = "Quinoa test: held";
  // Rules enough to reach a pause, all of which make the Headword itself.
  const rules = Array<string>(3000).fill("SFX A 0 0 .");
  await secondDialog.willPick(
    ...htmlDictionaryFiles(bookname, { cat: "<p>Held for a while.</p>" }),
    ...hunspellPair(
      ["SET UTF-8", `SFX A Y ${rules.length}`, ...rules],
      ["cat/A"],
    ),
  );
  await addButton(second).click();
  await held();
  // The row has the name of its files until the import is done.
  const progress = row(second, "made-up").getByRole("progressbar");
  await expect(progress).not.toHaveJSProperty("value", 0);
  expect(await ownsPool(page)).toBe(true);

  await page.close();

  await expect(enabledButton(second, bookname)).toBeVisible();
  await expect(rows(second)).toHaveCount(2);
  await expect(otherNotices(second)).toHaveCount(0);
  const cat = await clickWord(second, "cat");
  await cat.getByRole("tab", { name: bookname }).click();
  await expect(cat.getByRole("article")).toHaveText("Held for a while.");
});
