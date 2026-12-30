// The dialog of the browser cannot be driven from a test, so most tests pass a
// function that ends as the dialog would, with real files (QA-1). Those of the
// default dialog replace only showPicker(), and end the dialog on the input it
// was called on.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { describeFileAccessContract } from "../core/file-access.contract.ts";
import { createInputFileAccess } from "./input-file-access.ts";

describeFileAccessContract("createInputFileAccess()", async (files) => {
  const chosen =
    files === "cancelled"
      ? []
      : files.map(({ name, bytes }) => new File([bytes], name));
  return createInputFileAccess(() => Promise.resolve(chosen));
});

/**
 * Replaces showPicker() for the running test: instead of a dialog, `end` acts
 * on the input it was called on, as the user would. Gives those inputs.
 */
function replacePicker(end: (input: HTMLInputElement) => void) {
  const inputs: HTMLInputElement[] = [];
  const picker = vi
    .spyOn(HTMLInputElement.prototype, "showPicker")
    .mockImplementation(function (this: HTMLInputElement) {
      inputs.push(this);
      end(this);
    });
  onTestFinished(() => picker.mockRestore());
  return inputs;
}

/** Ends the dialog of `input` as when the user chooses files with these names. */
function choose(input: HTMLInputElement, ...names: string[]) {
  const transfer = new DataTransfer();
  for (const name of names) transfer.items.add(new File(["x"], name));
  input.files = transfer.files;
  input.dispatchEvent(new Event("change"));
}

describe("createInputFileAccess()", () => {
  // Several files at once for the Open command (OPEN-1), one for a track
  // (PLAY-27).
  it.each([
    ["pick", true],
    ["pickOne", false],
  ] as const)(
    "asks the dialog for %s with multiple %s",
    async (method, multiple) => {
      let asked: unknown;
      const access = createInputFileAccess((options) => {
        asked = options;
        return Promise.resolve([]);
      });

      await access[method]();

      expect(asked).toEqual({ multiple });
    },
  );

  it("passes on a failure of the dialog", async () => {
    const cause = new DOMException("Not allowed.", "NotAllowedError");
    const access = createInputFileAccess(() => Promise.reject(cause));

    await expect(access.pick()).rejects.toBe(cause);
    await expect(access.pickOne()).rejects.toBe(cause);
  });

  it("gives the files chosen in its own dialog, in order", async () => {
    replacePicker((input) => choose(input, "b.mp4", "a.srt"));
    const access = createInputFileAccess();

    const files = await access.pick();

    expect(files.map(({ name }) => name)).toEqual(["b.mp4", "a.srt"]);
  });

  it("gives no files when the user closes its own dialog", async () => {
    replacePicker((input) => input.dispatchEvent(new Event("cancel")));
    const access = createInputFileAccess();

    await expect(access.pick()).resolves.toEqual([]);
  });

  // Detached, so that no page holds it; no accept, so that no file type is
  // hidden.
  it("shows each pick on a new detached file input without accept", async () => {
    const inputs = replacePicker((input) =>
      input.dispatchEvent(new Event("cancel")),
    );
    const access = createInputFileAccess();

    await access.pick();
    await access.pickOne();

    expect(
      inputs.map(({ type, multiple, accept, isConnected }) => ({
        type,
        multiple,
        accept,
        isConnected,
      })),
    ).toEqual([
      { type: "file", multiple: true, accept: "", isConnected: false },
      { type: "file", multiple: false, accept: "", isConnected: false },
    ]);
    expect(inputs[0]).not.toBe(inputs[1]);
  });

  // The browser refuses to show the dialog without a user gesture.
  it("rejects the pick when its own dialog is not shown", async () => {
    const cause = new DOMException("Needs a user gesture.", "NotAllowedError");
    replacePicker(() => {
      throw cause;
    });
    const access = createInputFileAccess();

    await expect(access.pick()).rejects.toBe(cause);
    await expect(access.pickOne()).rejects.toBe(cause);
  });
});
