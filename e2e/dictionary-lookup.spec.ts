// Looking up a clicked Word on the production build, in the files of the real
// dictionary Worker and under the production headers (DICT-14 to DICT-20, POP-10,
// POP-11, POP-14).
import {
  clickWord,
  COMPRESSED,
  dictionaryWorker,
  fixtureFiles,
  htmlDictionaryFiles,
  hunspellPair,
  importDictionaries,
  openSettings,
  otherNotices,
  PLAIN,
  TYPED,
} from "./fixtures/dictionaries.ts";
import { loggedError } from "./fixtures/logged.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(({ isMobile }) => isMobile, "The mobile UI has no player yet.");

test("shows the articles for a Word on the Tab of each dictionary, the first with a result open", async ({
  page,
}) => {
  const dialog = await openSettings(page, { text: "They polish the bell" });
  await importDictionaries(
    page,
    dialog,
    [...fixtureFiles("compressed"), ...fixtureFiles("typed")],
    COMPRESSED,
    TYPED,
  );

  const polish = await clickWord(page, "polish");

  await expect(polish.getByRole("tab")).toHaveText([COMPRESSED, TYPED]);
  await expect(polish.getByRole("tab", { selected: true })).toHaveText(
    COMPRESSED,
  );
  // The Headword as written first, without a heading; then the others under
  // theirs, the synonym last (DICT-15, POP-11).
  await expect(polish.getByRole("article")).toHaveText([
    "/polish/To rub a thing until it shines.",
    "Polish /Polish/Of Poland or its language.",
    "shine /shine/To give off light.",
  ]);

  const bell = await clickWord(page, "bell");

  await expect(bell.getByRole("tab", { selected: true })).toHaveText(TYPED);
  // The sound data in this article is left out.
  await expect(bell.getByRole("article")).toHaveText(
    "/bel/A hollow thing that rings.",
  );

  await bell.getByRole("tab", { name: COMPRESSED }).click();

  await expect(bell.getByRole("tabpanel")).toHaveText("Not found");
});

test("shows the parts of a Word with an apostrophe or a hyphen that no dictionary has whole", async ({
  page,
}) => {
  const dialog = await openSettings(page, {
    text: "They're e-mail mother-in-law",
  });
  await importDictionaries(page, dialog, fixtureFiles("plain"), PLAIN);
  /** The Headwords of the articles that a click on this Word shows. */
  const headings = async (word: string) =>
    (await clickWord(page, word))
      .getByRole("article")
      .getByRole("heading", { level: 3 });

  // The last part first (DICT-17).
  await expect(await headings("They're")).toHaveText(["re", "they"]);
  // Without its hyphen it is a Headword, so "mail" is not looked up (DICT-18).
  await expect(await headings("e-mail")).toHaveText(["email"]);
  // In the order of the text (DICT-18).
  await expect(await headings("mother-in-law")).toHaveText([
    "mother",
    "in",
    "law",
  ]);
});

test("shows the article of the base word for an inflected form that the Hunspell files make", async ({
  page,
}) => {
  const dialog = await openSettings(page, {
    text: "He carries what she carried",
  });
  const bookname = "Quinoa test: forms";
  // After a consonant, "y" gives way to "ies" and "ied" (DICT-30).
  const forms = hunspellPair(
    [
      "SET UTF-8",
      "SFX S Y 1",
      "SFX S y ies [^aeiou]y",
      "SFX D Y 1",
      "SFX D y ied [^aeiou]y",
    ],
    ["carry/SD"],
  );
  const files = htmlDictionaryFiles(bookname, {
    carry: "<p>To take from one place to another.</p>",
  });
  await importDictionaries(page, dialog, [...files, ...forms], bookname);
  // Neither a warning about the forms nor an ignored file.
  await expect(otherNotices(page)).toHaveCount(0);

  for (const word of ["carries", "carried"]) {
    const article = (await clickWord(page, word)).getByRole("article");

    // Under its own Headword, which the clicked Word is not (POP-11).
    await expect(article).toHaveText(
      "carry To take from one place to another.",
    );
  }
});

test("shows the looks of an HTML article under the policy of the server, and loads nothing for it", async ({
  page,
}) => {
  const dialog = await openSettings(page, { text: "One apple" });
  const bookname = "Quinoa test: HTML";
  const files = htmlDictionaryFiles(bookname, {
    apple:
      '<p>A <b>ripe</b> <span style="color: #ff8000">orange</span> fruit.' +
      '<img src="https://example.com/apple.png"></p>',
  });
  await importDictionaries(page, dialog, files, bookname);

  const article = (await clickWord(page, "apple")).getByRole("article");

  await expect(article).toHaveText("A ripe orange fruit.");
  await expect(article.getByText("ripe", { exact: true })).toHaveCSS(
    "font-weight",
    "700",
  );
  // The policy lets no style attribute of markup through; the guard would see
  // one that is refused, and the image too.
  await expect(article.getByText("orange", { exact: true })).toHaveCSS(
    "color",
    "rgb(255, 128, 0)",
  );
});

test("finds a Word again after the dictionary Worker has crashed", async ({
  page,
  guard,
}) => {
  const dialog = await openSettings(page, { text: "The cat" });
  await importDictionaries(
    page,
    dialog,
    fixtureFiles("compressed"),
    COMPRESSED,
  );
  const crashed = dictionaryWorker(page);
  const gone = new Promise((resolve) => crashed.once("close", resolve));

  // A real trap of WebAssembly that nothing catches, as one of SQLite would be.
  await crashed.evaluate(() => {
    // One exported function "f", whose only instruction is `unreachable`.
    const module = new WebAssembly.Module(
      Uint8Array.from([
        0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 3, 2, 1, 0, 7, 5,
        1, 1, 0x66, 0, 0, 0x0a, 5, 1, 3, 0, 0, 0x0b,
      ]),
    );
    const { f } = new WebAssembly.Instance(module).exports;
    setTimeout(f as () => void);
    // Resolves after the trap, so that the page hears of it before the click.
    return new Promise((resolve) => setTimeout(resolve));
  });
  const cat = await clickWord(page, "cat");

  await expect(cat.getByRole("article")).toHaveText(
    "/cat/A small animal that purrs.",
  );
  // Another Worker has found it.
  await gone;
  // The user hears nothing of a crash that a repeated search makes good; it is
  // only logged (DICT-20).
  const logged = loggedError(
    "app.unexpected-error",
    /LookupFailure: The dictionary was not searched \(crashed\): /,
  );
  await expect
    .poll(() => guard.problems())
    .toEqual([expect.stringMatching(logged)]);
  guard.allow(logged);
  await expect(page.getByRole("alert")).toHaveCount(0);
});
