// What the user does with imported dictionaries in the dictionary settings, seen in
// the Tabs of the Translation pop-up and after a reload, on the production build
// with the files of the real dictionary Worker (DICT-25, DICT-31, DICT-32, STORE-2).
import {
  clickWord,
  COMPRESSED,
  enabledButton,
  fixtureFiles,
  htmlDictionaryFiles,
  importDictionaries,
  openSettings,
  openWithText,
  PLAIN,
  row,
  rows,
  TYPED,
} from "./fixtures/dictionaries.ts";
import { onPhone } from "./fixtures/device.ts";
import { expect, test } from "./fixtures/test.ts";

const TEXT = "They polish";

/**
 * These go to and fro between the settings and the pop-up, which the desktop shows
 * side by side. What a phone shows of them is in mobile-dictionaries.spec.ts.
 */
const NO_WAY_BACK =
  "On a phone nothing but a pop-up without a dictionary opens the settings yet.";

test("has a Tab for each enabled dictionary in the order of the settings, also after a reload", async ({
  page,
}) => {
  test.skip(onPhone(), NO_WAY_BACK);
  const dialog = await openSettings(page, { text: TEXT });
  await importDictionaries(
    page,
    dialog,
    ["plain", "compressed", "typed"].flatMap(fixtureFiles),
    PLAIN,
    COMPRESSED,
    TYPED,
  );
  /** Demands these Tabs for a Word that `typed` alone does not have. */
  const expectTabs = async (...booknames: string[]) => {
    const polish = await clickWord(page, "polish");
    await expect(polish.getByRole("tab")).toHaveText(booknames);
    return polish;
  };
  await expectTabs(PLAIN, COMPRESSED, TYPED);

  await enabledButton(page, COMPRESSED).click();

  await expect(enabledButton(page, COMPRESSED)).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expectTabs(PLAIN, TYPED);

  // Past the disabled one, which has a place too, and then past the first.
  const up = row(page, TYPED).getByRole("button", { name: "Move up" });
  await up.click();
  await up.click();

  await expect(up).toHaveAttribute("aria-disabled", "true");
  await expectTabs(TYPED, PLAIN);

  await openWithText(page, { text: TEXT });

  const polish = await expectTabs(TYPED, PLAIN);
  // The first with a result, not the first (POP-10).
  await expect(polish.getByRole("article").first()).toHaveText(
    "To rub a thing until it shines.",
  );
});

test("removes a dictionary once that is confirmed, and leads back to the settings when the others are disabled", async ({
  page,
}) => {
  test.skip(onPhone(), NO_WAY_BACK);
  const dialog = await openSettings(page, { text: TEXT });
  await importDictionaries(
    page,
    dialog,
    ["plain", "compressed"].flatMap(fixtureFiles),
    PLAIN,
    COMPRESSED,
  );
  const compressed = row(page, COMPRESSED);

  await compressed.getByRole("button", { name: "Remove", exact: true }).click();
  await compressed.getByRole("button", { name: "Confirm remove" }).click();

  await expect(rows(page)).toHaveCount(1);
  const one = await clickWord(page, "polish");
  await expect(one.getByRole("tab")).toHaveText([PLAIN]);

  await enabledButton(page, PLAIN).click();
  await openWithText(page, { text: TEXT });

  // A file left of the removed one would be an enabled dictionary again, whose
  // Tab would stand here (POP-21).
  const none = await clickWord(page, "polish");
  await expect(none.getByText("No dictionary is enabled")).toBeVisible();
  await none.getByRole("button", { name: "Dictionary settings" }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(enabledButton(page, PLAIN)).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  await enabledButton(page, PLAIN).click();

  const again = await clickWord(page, "polish");
  await expect(again.getByRole("tab")).toHaveText([PLAIN]);
});

test("replaces a dictionary that is imported again, in its place", async ({
  page,
}) => {
  const bookname = "Quinoa test: editions";
  /** The files of the dictionary, whose article is this text. */
  const edition = (text: string) =>
    htmlDictionaryFiles(bookname, { polish: `<p>${text}</p>` });
  const dialog = await openSettings(page, { text: TEXT });
  await importDictionaries(
    page,
    dialog,
    [...edition("The first edition."), ...fixtureFiles("compressed")],
    bookname,
    COMPRESSED,
  );

  // They are imported one after another, so the new edition is there by the time
  // the other dictionary is.
  await importDictionaries(
    page,
    dialog,
    [...edition("The second edition."), ...fixtureFiles("typed")],
    TYPED,
  );

  const names = [bookname, COMPRESSED, TYPED];
  await expect(rows(page)).toContainText(names);
  // Which other rows would not keep from passing.
  await expect(rows(page)).toHaveCount(names.length);
  /** Demands one Tab for each, the first with an article of the new edition. */
  const expectReplaced = async () => {
    const polish = await clickWord(page, "polish");
    await expect(polish.getByRole("tab")).toHaveText(names);
    await expect(polish.getByRole("article")).toHaveText("The second edition.");
  };
  await expectReplaced();

  await openWithText(page, { text: TEXT });

  await expectReplaced();
});
