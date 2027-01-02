// Which Workers a test has running, as no page can tell (ADR 0005).
import { cdp } from "vitest/browser";

/** What is asked of Chrome itself. */
interface Session {
  send(
    method: "Target.getTargets",
    parameters: { filter: readonly object[] },
  ): Promise<{
    targetInfos: { type: string; url: string; parentFrameId?: string }[];
  }>;
  send(method: "Page.getFrameTree"): Promise<{
    frameTree: { childFrames: { frame: { id: string; url: string } }[] };
  }>;
}

/**
 * The names of the scripts of the Workers that this test file has running now; "" for
 * one that has only just been started.
 */
export async function runningWorkers(): Promise<string[]> {
  const session = cdp() as unknown as Session;
  // Test files run side by side, each in a frame of its own.
  const { frameTree } = await session.send("Page.getFrameTree");
  const own = frameTree.childFrames.find(
    ({ frame }) => frame.url === location.href,
  );
  if (!own) throw new Error("Chrome does not know the frame of this test.");
  const { targetInfos } = await session.send("Target.getTargets", {
    // Without a filter it leaves the Workers out.
    filter: [{}],
  });
  return targetInfos
    .filter(({ type }) => type === "worker")
    .filter(({ parentFrameId }) => parentFrameId === own.frame.id)
    .map(({ url }) => url.split("?")[0]!.split("/").at(-1)!)
    .toSorted();
}
