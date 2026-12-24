// What every FileAccess must do (QA-2). The same suite checks the platform
// implementations and the fake the unit tests use, so that the fake cannot drift
// from the real thing.
//
// It does not cover a file that can no longer be read: a real one cannot be made
// so from a test, and the fake's own test covers the fake.
import { describe, expect, it } from "vitest";
import type { FileAccess } from "./file-access.ts";

/** A file as the user has it before picking it. */
export interface FileContent {
  readonly name: string;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

/**
 * Runs the contract against one implementation. `create` is called once per test
 * and gives a FileAccess whose next `pick` ends with the user choosing `files` in
 * this order, or closing the dialog when it is "cancelled".
 */
export function describeFileAccessContract(
  name: string,
  create: (files: readonly FileContent[] | "cancelled") => Promise<FileAccess>,
): void {
  /** The file picked when the user chooses one with these bytes. */
  const pickOne = async (...bytes: number[]) => {
    const access = await create([
      { name: "a.bin", bytes: new Uint8Array(bytes) },
    ]);
    const [file] = await access.pick();
    if (!file) throw new Error("The pick gave no file.");
    return file;
  };

  describe(`${name} as FileAccess`, () => {
    it("gives every picked file with its name and size, in order", async () => {
      const access = await create([
        { name: "b.mp4", bytes: new Uint8Array([1, 2, 3]) },
        { name: "a.srt", bytes: new Uint8Array([4]) },
        { name: "C.TXT", bytes: new Uint8Array([5, 6]) },
      ]);

      const files = await access.pick();

      expect(files.map(({ name, size }) => ({ name, size }))).toEqual([
        { name: "b.mp4", size: 3 },
        { name: "a.srt", size: 1 },
        { name: "C.TXT", size: 2 },
      ]);
    });

    it("reads a range from the middle of a file", async () => {
      const file = await pickOne(10, 11, 12, 13, 14);

      await expect(file.read(1, 3)).resolves.toEqual(
        new Uint8Array([11, 12, 13]),
      );
    });

    it("gives only the bytes there are when a range passes the end", async () => {
      const file = await pickOne(10, 11, 12);

      await expect(file.read(2, 5)).resolves.toEqual(new Uint8Array([12]));
      await expect(file.read(3, 5)).resolves.toEqual(new Uint8Array());
    });

    it("gives an empty file as a file without bytes", async () => {
      const file = await pickOne();

      expect(file.size).toBe(0);
      await expect(file.read(0, 5)).resolves.toEqual(new Uint8Array());
    });

    it("gives no files when the user closes the dialog", async () => {
      const access = await create("cancelled");

      await expect(access.pick()).resolves.toEqual([]);
    });

    it("gives the one file the user chooses for pickOne", async () => {
      const access = await create([
        { name: "a.srt", bytes: new Uint8Array([7, 8]) },
      ]);

      const file = await access.pickOne();

      expect(file).toMatchObject({ name: "a.srt", size: 2 });
      await expect(file?.read(0, 2)).resolves.toEqual(new Uint8Array([7, 8]));
    });

    it("gives null for pickOne when the user closes the dialog", async () => {
      const access = await create("cancelled");

      await expect(access.pickOne()).resolves.toBeNull();
    });
  });
}
