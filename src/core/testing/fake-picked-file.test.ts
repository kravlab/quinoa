import { expect, it } from "vitest";
import { FakePickedFile } from "./fake-picked-file.ts";

// The rest is covered by the FileAccess contract, which picks these files.
it("rejects every read once the file was made unreadable", async () => {
  const file = new FakePickedFile("a.mp4", new Uint8Array([1, 2]));
  const cause = new Error("gone");

  file.makeUnreadable(cause);

  await expect(file.read(0, 1)).rejects.toBe(cause);
});

it("holds up its reads until they are released, and counts them", async () => {
  const file = new FakePickedFile("a.srt", new Uint8Array([1, 2]));
  expect(file.reads).toBe(0);
  const release = file.holdReads();
  let bytes: Uint8Array | null = null;

  const reading = file.read(0, 2).then((read) => (bytes = read));
  for (let turn = 0; turn < 5; turn++) await Promise.resolve();
  expect(bytes).toBeNull();
  release();

  await reading;
  expect(bytes).toEqual(new Uint8Array([1, 2]));
  expect(file.reads).toBe(1);
});

it("fails a held read of a file made unreadable while it was held", async () => {
  const file = new FakePickedFile("a.srt");
  const release = file.holdReads();
  const cause = new Error("gone");
  const reading = file.read(0, 0);

  file.makeUnreadable(cause);
  release();

  await expect(reading).rejects.toBe(cause);
});
