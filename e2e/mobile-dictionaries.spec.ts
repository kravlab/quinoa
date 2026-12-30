// The dictionary settings of the mobile UI, a view over the whole screen, with the
// files of an <input> and the real dictionary Worker (UI-9, UI-12, STORE-14).
import { dismiss } from "./fixtures/controls.ts";
import {
  clickWord,
  COMPRESSED,
  dictionarySettings,
  enabledButton,
  fixtureFiles,
  importDictionaries,
  openDictionarySettings,
  openWithText,
  PLAIN,
  row,
  rows,
  TYPED,
} from "./fixtures/dictionaries.ts";
import { slider } from "./fixtures/player.ts";
import { boxOf } from "./fixtures/subtitle-text.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(
  ({ isMobile }) => !isMobile,
  "The desktop UI shows the settings beside the video.",
);

const TEXT = "They polish";

test("imports, disables, moves and removes dictionaries over the whole screen, and goes Back to the video", async ({
  page,
}) => {
  const dialog = await openDictionarySettings(page, { text: TEXT });
  expect(await dictionarySettings(page).boundingBox()).toEqual(
    await page.getByRole("main").boundingBox(),
  );
  await importDictionaries(
    page,
    dialog,
    ["plain", "compressed", "typed"].flatMap(fixtureFiles),
    PLAIN,
    COMPRESSED,
    TYPED,
  );

  await enabledButton(page, PLAIN).tap();
  await expect(enabledButton(page, PLAIN)).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await row(page, TYPED).getByRole("button", { name: "Move up" }).tap();
  await expect(rows(page)).toContainText([PLAIN, TYPED, COMPRESSED]);
  await enabledButton(page, PLAIN).tap();
  await expect(enabledButton(page, PLAIN)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await row(page, COMPRESSED)
    .getByRole("button", { name: "Remove", exact: true })
    .tap();
  const confirm = row(page, COMPRESSED).getByRole("button", {
    name: "Confirm remove",
  });
  // A second tap that comes too soon is not taken for an answer (DICT-32), so it
  // is tapped as often as a user would.
  await expect(async () => {
    await confirm.tap({ timeout: 1_000 });
    await expect(rows(page)).toHaveCount(2, { timeout: 1_000 });
  }).toPass();

  const polish = await clickWord(page, "polish");
  await expect(polish.getByRole("tab")).toHaveText([PLAIN, TYPED]);

  // Loads the app again.
  await openWithText(page, { text: TEXT });
  const again = await clickWord(page, "polish");
  await expect(again.getByRole("tab")).toHaveText([PLAIN, TYPED]);
});

test("the system Back action leaves the settings, and the video is where it was", async ({
  page,
}) => {
  const dialog = await openWithText(page);
  await slider(page).fill("2500");
  const word = await clickWord(page, "panic");
  await word.getByRole("button", { name: "Connect a dictionary" }).tap();
  await expect(dictionarySettings(page)).toBeVisible();
  // A dialog that is closed without a pick leaves the settings as they were.
  await dialog.willCancel();
  await dictionarySettings(page)
    .getByRole("button", { name: "Add dictionaries" })
    .tap();
  await expect.poll(() => dialog.calls()).toHaveLength(2);
  await expect(rows(page)).toHaveCount(0);

  await dismiss(page);

  await expect(dictionarySettings(page)).toHaveCount(0);
  await expect(page.locator("video")).toHaveJSProperty("currentTime", 2.5);
  const panel = await boxOf(slider(page));
  expect(panel.bottom).toBeLessThan(page.viewportSize()!.height);
});
