// The list of the dictionaries in the dictionary settings, and what can be done
// with its rows (DICT-7, DICT-8, DICT-25, ERR-4).
import { beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { dictionaryNamed } from "../../core/testing/picked-dictionaries.ts";
import {
  addButton,
  dictionaryList,
  openSettings,
  progressOf,
  rowButton,
  rowOf,
  rowNames,
} from "../shared/testing/dictionary-settings.ts";
import { renderDesktop } from "./testing/render-desktop.ts";

// Wide enough for the Notices to stand beside the settings, not over them.
beforeEach(() => page.viewport(800, 450));

/** The settings with "one" held at a quarter of its import, and "two" queued. */
async function renderImporting() {
  const harness = await renderDesktop();
  await openSettings(harness);
  const letGo = harness.dictionaryStore.holdImports(0.25);
  await harness.importDictionaries(
    ...dictionaryNamed("one", "First"),
    ...dictionaryNamed("two", "Second"),
  );
  await expect.element(rowOf("two")).toBeVisible();
  return Object.assign(harness, { letGo });
}

describe("the row of a dictionary that is being imported", () => {
  it("shows how far the import is, until it has ended (DICT-7)", async () => {
    const { letGo } = await renderImporting();

    expect(progressOf("one")).toBe(0.25);
    expect(progressOf("two")).toBe(0);

    letGo();
    await expect.poll(rowNames).toEqual(["First", "Second"]);
    expect(dictionaryList.getByRole("progressbar").elements()).toEqual([]);
  });

  it("goes with its import by Cancel, and the other stays (DICT-7)", async () => {
    const harness = await renderImporting();

    await rowButton("two", "Cancel").click();

    await expect.element(rowOf("two")).not.toBeInTheDocument();
    harness.letGo();
    await expect.poll(rowNames).toEqual(["First"]);
    expect(harness.notices).toEqual([]);
  });
});

/** The settings with the failed "one" and "two", each without its `.ifo`. */
async function renderFailed() {
  const harness = await renderDesktop();
  await openSettings(harness);
  await harness.importDictionaries(
    ...dictionaryNamed("one", "First").slice(1),
    ...dictionaryNamed("two", "Second").slice(1),
  );
  await expect.element(rowOf("two")).toBeVisible();
  return harness;
}

describe("the row of a dictionary whose import has failed", () => {
  it("says why, with an error sign and its two actions (DICT-8, ERR-4)", async () => {
    await renderFailed();

    const row = rowOf("one");
    await expect
      .element(
        row.getByText("Import failed: some of the files are missing", {
          exact: true,
        }),
      )
      .toBeVisible();
    const actions = row.getByRole("button").elements();
    expect(actions.map((each) => each.textContent.trim())).toEqual([
      "Pick files again",
      "Dismiss",
    ]);
    const sign = row.element().querySelector("svg")!;
    expect(getComputedStyle(sign).color).toBe("rgb(255, 143, 128)");
    // The Notice has told it already: the row is no alert of its own.
    expect(row.element().querySelector('[role="alert"]')).toBeNull();
  });

  it("goes with its Notice by Dismiss, and the other stays (ERR-6)", async () => {
    await renderFailed();
    /** The Notice that says the import of this dictionary has failed. */
    const noticeAbout = (name: string) =>
      page.getByRole("alert").filter({ hasText: `“${name}” was not imported` });
    await expect.element(noticeAbout("one")).toBeVisible();

    await rowButton("one", "Dismiss").click();

    await expect.element(rowOf("one")).not.toBeInTheDocument();
    await expect.element(noticeAbout("one")).not.toBeInTheDocument();
    expect(rowOf("two").elements()).toHaveLength(1);
    expect(noticeAbout("two").elements()).toHaveLength(1);
  });

  it("gives way to the files picked again (DICT-8)", async () => {
    const harness = await renderFailed();
    harness.fileAccess.nextPick(dictionaryNamed("one", "First"));

    await rowButton("one", "Pick files again").click();

    await expect.element(rowOf("First")).toBeVisible();
    expect(rowOf("one").elements()).toEqual([]);
    expect(rowOf("two").elements()).toHaveLength(1);
  });
});

describe("the focus on a button that goes", () => {
  it.each([
    { button: "Cancel", render: renderImporting },
    { button: "Dismiss", render: renderFailed },
    { button: "Pick files again", render: renderFailed },
  ])(
    "moves to Add dictionaries from $button once it is pressed",
    async ({ button, render }) => {
      const { fileAccess } = await render();
      fileAccess.nextPick(dictionaryNamed("three", "Third"));
      const pressed = rowButton("one", button);
      (pressed.element() as HTMLElement).focus();

      await userEvent.keyboard("{Enter}");

      await expect.element(pressed).not.toBeInTheDocument();
      expect(document.activeElement).toBe(addButton.element());
    },
  );

  it("moves on only when the import of its own row ends", async () => {
    const { dictionaryStore, letGo } = await renderImporting();
    const cancel = rowButton("two", "Cancel").element() as HTMLElement;
    cancel.focus();

    letGo();
    const letSecondGo = dictionaryStore.holdImports(0.5);
    await expect.element(rowOf("First")).toBeVisible();
    await expect.poll(() => progressOf("two")).toBe(0.5);
    expect(document.activeElement).toBe(cancel);

    letSecondGo();
    await expect.element(rowOf("Second")).toBeVisible();
    expect(document.activeElement).toBe(addButton.element());
  });
});

describe("Add dictionaries", () => {
  it("imports the picked dictionary, which is then listed (DICT-25)", async () => {
    const harness = await renderDesktop();
    await openSettings(harness);
    expect(dictionaryList.elements()).toEqual([]);
    harness.fileAccess.nextPick(dictionaryNamed("cs-en", "Czech"));

    await addButton.click();

    await expect.poll(rowNames).toEqual(["Czech"]);
  });
});
