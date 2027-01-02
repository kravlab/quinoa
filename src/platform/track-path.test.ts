// The helpers that the paths of the tracks share.
import { describe, expect, it, vi } from "vitest";
import { noteReach } from "./worker/conversion/track-path.ts";

describe("noteReach", () => {
  it("notes how far the track reaches before the fragment is handed out", () => {
    const track = { reached: 0 };
    const onFragment = vi.fn(() => track.reached);
    const bytes = Uint8Array.of(1);

    noteReach(track, onFragment)(bytes, 5, [4]);

    expect(onFragment).toHaveBeenCalledExactlyOnceWith(bytes, 5, [4]);
    expect(onFragment).toHaveReturnedWith(5);
  });
});
