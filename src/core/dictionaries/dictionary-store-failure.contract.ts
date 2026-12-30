// The part of the DictionaryStore contract about imports that fail (DICT-8).
import { describe, expect, it } from "vitest";
import type { PickedFile } from "../file-access.ts";
import { idxRecord, type StarDictContents } from "../testing/stardict-files.ts";
import {
  ImportFailure,
  type ImportFailureReason,
} from "./dictionary-importer.ts";
import {
  findIn,
  expectOnlyKept,
  importStarDict,
  pickedFiles,
  small,
  withKept,
  type OpenedStore,
  type StartStore,
} from "./dictionary-store-harness.contract.ts";

/** Defines these tests; `open` gives a store per test. */
export function describeFailures(open: StartStore): void {
  describe("a failed import", () => {
    /** Imports these files as "a" and expects that it fails and leaves nothing. */
    async function expectFailure(
      opened: OpenedStore,
      files: readonly PickedFile[],
      reason: ImportFailureReason,
    ) {
      const ended = importStarDict(opened.store, "a", files);

      const failure: unknown = await ended.catch((cause: unknown) => cause);
      expect(failure).toBeInstanceOf(ImportFailure);
      expect(failure).toMatchObject({ reason });
      await expectOnlyKept(opened);
    }

    it.each<{
      reason: ImportFailureReason;
      what: string;
      contents: StarDictContents;
    }>([
      {
        reason: "unsupported-version",
        what: "another version",
        contents: { ifo: { version: "2.4.3" } },
      },
      {
        reason: "damaged",
        what: "fewer entries than it says",
        contents: { ifo: { wordcount: "2" } },
      },
      {
        // The first article is good, and in an earlier chunk than the end.
        reason: "damaged",
        what: "an article beyond the .dict",
        contents: {
          ifo: { wordcount: "2" },
          idx: idxRecord("ab", 0, 3) + idxRecord("cd", 3, 2 * 1024 * 1024),
          dict: "-".repeat(2 * 1024 * 1024),
        },
      },
    ])("leaves nothing of files with $what", async ({ reason, contents }) => {
      const opened = await withKept(open);
      const files = await pickedFiles(opened.harness, contents);

      await expectFailure(opened, files, reason);
    });

    it("names a damaged dictionary as it names itself (ERR-16)", async () => {
      const { harness, store } = await open();
      const files = await pickedFiles(harness, { ifo: { wordcount: "2" } });

      const ended = importStarDict(store, "a", files);

      await expect(ended).rejects.toMatchObject({
        reason: "damaged",
        dictionaryName: "Small",
      });
    });

    it("leaves nothing of files that are not all there", async () => {
      const opened = await withKept(open);
      const files = await pickedFiles(opened.harness);

      await expectFailure(
        opened,
        files.filter(({ name }) => name !== "small.dict"),
        "incomplete",
      );
    });

    it("leaves nothing of files of which one can no longer be read", async () => {
      const opened = await withKept(open);
      const [ifo, idx] = await pickedFiles(opened.harness);
      const dict = await opened.harness.unreadableFile("small.dict");

      await expectFailure(opened, [ifo!, idx!, dict], "unreadable");
    });

    it("leaves nothing when the storage becomes full, and lets the next one in", async () => {
      const opened = await withKept(open);
      const { harness, store } = opened;
      const files = await pickedFiles(harness, {
        dict: "-".repeat(2 * 1024 * 1024),
      });

      const makeRoom = await harness.fillStorage();
      const failure = await importStarDict(store, "a", files).catch(
        (cause: unknown) => cause,
      );
      await makeRoom();

      expect(failure).toBeInstanceOf(ImportFailure);
      expect(failure).toMatchObject({ reason: "storage-full" });
      await importStarDict(store, "b", files);
      expect(await findIn(store, "b", "primary", "ab")).toHaveLength(1);
      const { dictionaries } = await (await harness.visit()).open();
      expect(dictionaries).toHaveLength(2);
      expect(dictionaries).toContainEqual(small("b"));
    });
  });
}
