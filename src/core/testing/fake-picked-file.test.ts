import { expect, it } from "vitest";
import { FakePickedFile } from "./fake-picked-file.ts";

// The rest is covered by the FileAccess contract, which picks these files.
it("rejects every read once the file was made unreadable", async () => {
  const file = new FakePickedFile("a.mp4", new Uint8Array([1, 2]));
  const cause = new Error("gone");

  file.makeUnreadable(cause);

  await expect(file.read(0, 1)).rejects.toBe(cause);
});
