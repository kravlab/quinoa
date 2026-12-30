import { describe, expect, it } from "vitest";
import { describeFileAccessContract } from "../file-access.contract.ts";
import type { PickedFile } from "../file-access.ts";
import { FakeFileAccess } from "./fake-file-access.ts";
import { FakePickedFile } from "./fake-picked-file.ts";

describeFileAccessContract("FakeFileAccess", (files) => {
  const access = new FakeFileAccess();
  access.nextPick(
    files === "cancelled"
      ? files
      : files.map(({ name, bytes }) => new FakePickedFile(name, bytes)),
  );
  return Promise.resolve(access);
});

describe("FakeFileAccess", () => {
  it("keeps a pending dialog open until the test chooses", async () => {
    const access = new FakeFileAccess();
    const choose = access.nextPickPending();
    const video = new FakePickedFile("a.mp4");
    let picked: readonly PickedFile[] | null = null;

    const pick = access.pick().then((files) => (picked = files));
    await Promise.resolve();
    expect(picked).toBeNull();

    choose([video]);
    await expect(pick).resolves.toEqual([video]);
  });

  it("rejects the pick that was queued to fail", async () => {
    const access = new FakeFileAccess();
    const cause = new Error("no dialog");
    access.nextPickFails(cause);

    await expect(access.pick()).rejects.toBe(cause);
  });

  it("rejects a pick that no test queued", async () => {
    await expect(new FakeFileAccess().pick()).rejects.toThrow(
      "No pick was queued.",
    );
  });

  it("counts the dialogs shown", async () => {
    const access = new FakeFileAccess();
    access.nextPick("cancelled");
    access.nextPick("cancelled");

    await access.pick();
    await access.pick();

    expect(access.dialogsShown).toBe(2);
  });

  it("counts apart the dialogs that take one file", async () => {
    const access = new FakeFileAccess();
    access.nextPick("cancelled");
    access.nextPick("cancelled");

    await access.pick();
    await access.pickOne();

    expect(access.oneFileDialogsShown).toBe(1);
    expect(access.dialogsShown).toBe(2);
  });
});
