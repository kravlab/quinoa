// What an import does when its Hunspell pair cannot be used (DICT-24), and when
// something else ends it during the form-generation step (DICT-8, ARCH-23).
import { describe, expect, it, vi } from "vitest";
import { ImportFailure } from "./dictionary-importer.ts";
import { importTools } from "../testing/import-tools.ts";
import {
  numbering,
  startWithForms,
  type FormsSetup,
} from "../testing/import-with-forms.ts";

/** A dictionary with one word, which has a form. */
const RUN = { articles: [["run", "jog"]], entries: ["run/S"] } as const;

/** Imports it with this Hunspell pair and cancels that in the first pause. */
function startCancelledInPause(pair: Pick<FormsSetup, "aff" | "entries">) {
  const controller = new AbortController();
  const reason = new Error("cancelled");
  const pauses = vi.fn(async () => controller.abort(reason));
  const { signal } = controller;
  const tools = importTools({ signal, pause: pauses });
  return {
    pauses,
    reason,
    ...startWithForms({ ...RUN, ...pair, change: { tools } }),
  };
}

describe("an unusable Hunspell pair", () => {
  it("leaves the dictionary without forms when the .aff is damaged", async () => {
    const { target, ended, found } = startWithForms({
      ...RUN,
      aff: "SET no-such-encoding\n",
    });

    expect(await ended).toMatchObject({
      name: "FormsFailure",
      reason: "damaged",
      cause: { message: expect.stringContaining("no-such-encoding") },
    });

    expect(found("run")).toEqual(["run: headword"]);
    expect(found("jog")).toEqual(["run: synonym"]);
    expect(target.meta.get("without-forms")).toBe("damaged");
    expect(target.state).toBe("committed");
  });

  it("takes the forms away again when the .dic ends too early", async () => {
    const { target, ended, found } = startWithForms({ ...RUN, count: 9000 });

    expect(await ended).toMatchObject({
      reason: "damaged",
      cause: { message: expect.stringContaining("9000") },
    });

    expect(found("runs")).toEqual([]);
    expect(found("run")).toEqual(["run: headword"]);
    expect(target.meta.get("without-forms")).toBe("damaged");
  });

  it.each(["aff", "dic"] as const)(
    "leaves the dictionary without forms when the .%s cannot be read",
    async (part) => {
      const cause = new Error("The file is gone.");
      const { target, pair, ended, found } = startWithForms(RUN);
      pair[part].makeUnreadable(cause);

      const failure = await ended;

      expect(failure).toMatchObject({ reason: "unreadable" });
      expect(failure?.cause).toBe(cause);
      expect(found("run")).toEqual(["run: headword"]);
      expect(target.meta.get("without-forms")).toBe("unreadable");
    },
  );
});

describe("an import that ends during the form-generation step", () => {
  it("reads no further in the .dic once it is cancelled", async () => {
    const controller = new AbortController();
    const reason = new Error("cancelled");
    const shares: number[] = [];
    const { target, pair, ended } = startWithForms({
      ...RUN,
      // Three reads of 16 KiB or less.
      entries: Array.from({ length: 4000 }, () => "running/S"),
      change: {
        tools: importTools({ signal: controller.signal }),
        onProgress(share) {
          // The first one is of the .aff.
          if (shares.push(share) === 2) controller.abort(reason);
        },
      },
    });

    await expect(ended).rejects.toBe(reason);
    expect(pair.dic.reads).toBe(1);
    expect(shares).not.toContain(1);
    expect(target.state).toBe("discarded");
  });

  it("leaves nothing when it is cancelled while an entry is expanded", async () => {
    const rules = Array.from({ length: 1500 }, () => "SFX A 0 0/A .\n");
    const { pauses, reason, target, ended } = startCancelledInPause({
      // Every form of the entry is the entry itself, two million times.
      aff: `SFX A Y 1500\n${rules.join("")}`,
      entries: ["run/A"],
    });

    await expect(ended).rejects.toBe(reason);
    expect(pauses).toHaveBeenCalledTimes(1);
    expect(target.state).toBe("discarded");
  });

  it("pauses after many entries that are each expanded fast", async () => {
    const { pauses, reason, pair, ended } = startCancelledInPause({
      aff: numbering("N", 10),
      entries: Array.from({ length: 1000 }, () => "run/N"),
    });

    await expect(ended).rejects.toBe(reason);
    expect(pauses).toHaveBeenCalledTimes(1);
    // The reads let others have their turn too, but here there is only one.
    expect(pair.dic.reads).toBe(1);
  });

  it("fails as a whole when the storage gets full while forms are written", async () => {
    let full = false;
    const { target, ended, found } = startWithForms({
      ...RUN,
      isFull: () => full,
      // No share is told before the form-generation step: there are no files of
      // the dictionary itself.
      change: {
        onProgress() {
          full = true;
        },
      },
    });

    await expect(ended).rejects.toBeInstanceOf(ImportFailure);
    await expect(ended).rejects.toMatchObject({ reason: "storage-full" });
    // The article was written before.
    expect(found("run")).toEqual(["run: headword"]);
    expect(target.meta.has("without-forms")).toBe(false);
    expect(target.state).toBe("discarded");
  });
});
