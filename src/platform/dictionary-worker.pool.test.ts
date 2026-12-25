// What the contract of DictionaryStore cannot see: how the store of platform and
// its Worker deal with errors, and with real files (ARCH-24, ERR-14).
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { ImportFailure } from "../core/dictionaries/dictionary-importer.ts";
import {
  importStarDict,
  pickedFiles,
} from "../core/dictionaries/dictionary-store-harness.contract.ts";
import { LocalFile } from "./local-file.ts";
import { openWith, usePool } from "./testing/dictionary-pools.ts";
import { UnreadableFile } from "./unreadable-file.ts";

/** The URL of a module with this code. */
function moduleWith(code: string): string {
  const url = URL.createObjectURL(
    new Blob([code], { type: "text/javascript" }),
  );
  onTestFinished(() => URL.revokeObjectURL(url));
  return url;
}

/**
 * The fixtures of a dictionary in dictzip and gzip, as another writer made it, as
 * data URLs: the server would have the browser unpack a `.gz`.
 */
const fixtures = import.meta.glob<string>(
  "../../tests/fixtures/stardict/compressed.*",
  { query: "?url&inline", import: "default", eager: true },
);

/** These fixtures as the user picks them. */
function compressed(): Promise<LocalFile[]> {
  return Promise.all(
    Object.entries(fixtures).map(async ([path, url]) => {
      const content = await (await fetch(url)).blob();
      const name = path.slice(path.lastIndexOf("/") + 1);
      return new LocalFile(new File([content], name));
    }),
  );
}

describe("the Worker of WorkerDictionaryStore", () => {
  it("reports each of its uncaught errors once, with its own stack", async () => {
    const harness = usePool();
    const store = await harness.visit();
    const script = new URL(
      "./worker/testing/uncaught-errors.ts",
      import.meta.url,
    );

    await openWith(script, store);

    await vi.waitFor(() => expect(harness.uncaught).toHaveLength(2));
    // Vitest itself sees an error that reaches the window, and fails the run.
    await new Promise((resolve) => setTimeout(resolve, 100));
    const stack = expect.stringContaining("uncaught-errors.ts");
    expect(harness.uncaught).toHaveLength(2);
    expect(harness.uncaught).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "RangeError",
          message: "nobody catches this",
          stack,
        }),
        expect.objectContaining({
          name: "TypeError",
          message: "nobody handles this",
          stack,
        }),
      ]),
    );
  });

  it.each([
    { what: "does not load", script: () => "data:text/plain,none" },
    { what: "throws", script: () => moduleWith("throw new Error('broken')") },
  ])("rejects every call when its script $what", async ({ script }) => {
    const harness = usePool();
    const store = await harness.visit();

    const opened = openWith(script(), store);

    await expect(opened).rejects.toThrow(
      "The dictionary Worker did not start.",
    );
    const files = await pickedFiles(harness);
    await expect(importStarDict(store, "a", files)).rejects.toThrow();
    await expect(store.find("a", "primary", "ab")).rejects.toThrow();
    expect(harness.uncaught).toEqual([]);
  });

  it("rejects a cancelled import with its reason also when it is gone", async () => {
    const harness = usePool();
    const store = await harness.visit();
    await store.open();
    const controller = new AbortController();
    const reason = { because: "cancelled" };

    const ended = importStarDict(store, "a", await pickedFiles(harness), {
      signal: controller.signal,
    });
    controller.abort(reason);
    store.close();

    await expect(ended).rejects.toBe(reason);
  });

  it("tells why an import failed with what the browser reported", async () => {
    const harness = usePool();
    const store = await harness.visit();
    await store.open();
    await harness.fillStorage();

    const ended = importStarDict(store, "a", await pickedFiles(harness));

    const failure = (await ended.catch((cause: unknown) => cause)) as Error;
    expect(failure).toBeInstanceOf(ImportFailure);
    expect(failure.message).toBe(
      "The dictionary was not imported (storage-full): SQLite could not write.",
    );
    const causes = [];
    for (let { cause } = failure; cause; { cause } = cause as Error) {
      causes.push((cause as Error).name);
    }
    expect(causes).toContain("QuotaExceededError");
  });

  // The FileAccess gives such a file when it is gone before the page has it.
  it("fails to import a file that was unreadable when it was picked", async () => {
    const harness = usePool();
    const store = await harness.visit();
    await store.open();
    const [ifo, idx] = await pickedFiles(harness);
    const cause = new DOMException("It is gone.", "NotFoundError");
    const dict = new UnreadableFile("small.dict", cause);

    const ended = importStarDict(store, "a", [ifo!, idx!, dict]);

    await expect(ended).rejects.toMatchObject({ reason: "unreadable", cause });
  });

  it("imports packed files, and finds what is in them", async () => {
    const harness = usePool();
    const store = await harness.visit();
    await store.open();

    const imported = await importStarDict(store, "a", await compressed());

    expect(imported.name).toBe("Quinoa fixture: compressed");
    const found = await store.find("a", "primary", "polish");
    const utf8 = new TextDecoder();
    expect(
      found.map(({ body, ...article }) => [article, utf8.decode(body)]),
    ).toEqual(
      expect.arrayContaining([
        [
          { headword: "Polish", kind: "headword", contentType: "tm" },
          "/Polish/\0Of Poland or its language.",
        ],
        [
          { headword: "polish", kind: "headword", contentType: "tm" },
          "/polish/\0To rub a thing until it shines.",
        ],
        [
          { headword: "shine", kind: "synonym", contentType: "tm" },
          "/shine/\0To give off light.",
        ],
      ]),
    );
    expect(found).toHaveLength(3);
  });
});
