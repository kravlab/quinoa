// Which implementation is chosen shows in the dialog a pick asks for. Both
// dialogs of the browser are replaced, and each ends as a closed one.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createFileAccess } from "./file-access.ts";

/** Picks once through `access` and names the dialog that was asked for. */
async function dialogOf(access: ReturnType<typeof createFileAccess>) {
  const asked: ("system" | "input")[] = [];
  const system = vi
    .spyOn(window, "showOpenFilePicker")
    .mockImplementation(() => {
      asked.push("system");
      return Promise.resolve([]);
    });
  const input = vi
    .spyOn(HTMLInputElement.prototype, "showPicker")
    .mockImplementation(function (this: HTMLInputElement) {
      asked.push("input");
      this.dispatchEvent(new Event("cancel"));
    });
  onTestFinished(() => {
    system.mockRestore();
    input.mockRestore();
  });
  await access.pick();
  return asked;
}

describe("createFileAccess()", () => {
  it("takes the system dialog on a desktop that has it", async () => {
    const access = createFileAccess({
      platform: "Linux",
      hasSystemDialog: true,
    });

    await expect(dialogOf(access)).resolves.toEqual(["system"]);
  });

  it("picks again on an input where the system dialog is missing", async () => {
    const access = createFileAccess({
      platform: undefined,
      hasSystemDialog: false,
    });

    await expect(dialogOf(access)).resolves.toEqual(["input"]);
  });

  it("picks again on an input on Android, which has the system dialog", async () => {
    const access = createFileAccess({
      platform: "Android",
      hasSystemDialog: true,
    });

    await expect(dialogOf(access)).resolves.toEqual(["input"]);
  });

  it("asks the running browser by default", async () => {
    // Chrome gives a new userAgentData on every read, so the getter is replaced
    // on what they all share.
    const shared = Object.getPrototypeOf(
      navigator.userAgentData,
    ) as NonNullable<Navigator["userAgentData"]>;
    const platform = vi
      .spyOn(shared, "platform", "get")
      .mockReturnValue("Android");
    onTestFinished(() => platform.mockRestore());

    await expect(dialogOf(createFileAccess())).resolves.toEqual(["input"]);
  });
});
