// The dialog itself cannot be driven from a test, so each test passes a function
// that ends as the dialog would, with handles of real files (QA-1).
import { describe, expect, it } from "vitest";
import { describeFileAccessContract } from "../core/file-access.contract.ts";
import { createSystemFileAccess } from "./system-file-access.ts";
import { temporaryDirectory, writeFile } from "./testing/opfs.ts";

/** How Chrome's dialog ends when the user closes it without a choice. */
const cancelled = () =>
  Promise.reject(new DOMException("The user aborted a request.", "AbortError"));

describeFileAccessContract("createSystemFileAccess()", async (files) => {
  if (files === "cancelled") return createSystemFileAccess(cancelled);
  const directory = await temporaryDirectory();
  const handles = await Promise.all(
    files.map(({ name, bytes }) => writeFile(directory, name, bytes)),
  );
  return createSystemFileAccess(() => Promise.resolve(handles));
});

describe("createSystemFileAccess()", () => {
  it.each([
    new DOMException("Must be handling a user gesture.", "SecurityError"),
    new TypeError("no dialog"),
  ])("passes on %s of the dialog", async (cause) => {
    const access = createSystemFileAccess(() => Promise.reject(cause));

    await expect(access.pick()).rejects.toBe(cause);
    await expect(access.pickOne()).rejects.toBe(cause);
  });

  // Several files at once (OPEN-1), and nothing that hides a file type or lets
  // the browser remember the pick (STORE-14).
  it("asks for a dialog that takes several files of any type", async () => {
    let asked: unknown;
    const access = createSystemFileAccess((options) => {
      asked = options;
      return Promise.resolve([]);
    });

    await access.pick();

    expect(asked).toEqual({ multiple: true });
  });

  // The Subtitles menu takes one file for a track (PLAY-27).
  it("asks for a dialog that takes one file for pickOne", async () => {
    let asked: unknown;
    const access = createSystemFileAccess((options) => {
      asked = options;
      return Promise.resolve([]);
    });

    await access.pickOne();

    expect(asked).toEqual({ multiple: false });
  });

  // A file can be deleted or moved between the dialog and the reading of its
  // handle. It must not fail the pick of the others (OPEN-7).
  it("gives a file that is gone as one that rejects in read", async () => {
    const directory = await temporaryDirectory();
    const handles = [
      await writeFile(directory, "gone.mp4", new Uint8Array([1])),
      await writeFile(directory, "here.srt", new Uint8Array([2])),
    ];
    await directory.removeEntry("gone.mp4");
    const access = createSystemFileAccess(() => Promise.resolve(handles));

    const files = await access.pick();

    expect(files.map(({ name, size }) => ({ name, size }))).toEqual([
      { name: "gone.mp4", size: 0 },
      { name: "here.srt", size: 1 },
    ]);
    await expect(files[1]?.read(0, 1)).resolves.toEqual(new Uint8Array([2]));
    await expect(files[0]?.read(0, 1)).rejects.toMatchObject({
      name: "NotFoundError",
    });
  });

  it("gives a file that is gone as one that rejects in read for pickOne", async () => {
    const directory = await temporaryDirectory();
    const handle = await writeFile(directory, "gone.srt", new Uint8Array([1]));
    await directory.removeEntry("gone.srt");
    const access = createSystemFileAccess(() => Promise.resolve([handle]));

    const file = await access.pickOne();

    expect(file).toMatchObject({ name: "gone.srt", size: 0 });
    await expect(file?.read(0, 1)).rejects.toMatchObject({
      name: "NotFoundError",
    });
  });

  // Headless Chrome closes the dialog at once, or refuses to show it when it
  // counts no user gesture before the call, which depends on how long the page
  // has been open. A wrong call gives neither, but a TypeError.
  it("asks for the system dialog of the browser by default", async () => {
    const access = createSystemFileAccess();

    const outcome: unknown = await access
      .pick()
      .catch((cause: DOMException) => cause.name);

    expect([[], "SecurityError"]).toContainEqual(outcome);
  });
});
