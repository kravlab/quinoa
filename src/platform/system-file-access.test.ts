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
