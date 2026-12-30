// What FileAccess's contract cannot check: a file that can no longer be read.
import { expect, it } from "vitest";
import { deletedVideo } from "./testing/video-files.ts";

it("rejects reading a file that was deleted after it was picked", async () => {
  const file = await deletedVideo();

  await expect(file.read(0, 1)).rejects.toMatchObject({
    name: "NotFoundError",
  });
});
