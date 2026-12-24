// How core gets an engine that has opened a file, both for a newly picked video
// and for Retry (PLAY-19).
import type { PickedFile } from "./file-access.ts";
import type { PlayerEngine } from "./player-engine.ts";

/**
 * Why core cancels an opening (ARCH-23): another one takes its place, or what it
 * was for is gone.
 */
export class Superseded extends Error {}

/**
 * Makes an engine, opens `file` with it and hands it to `adopt` at once: nothing
 * can cancel between the last look at `signal` and `adopt`. Resolves to what
 * `adopt` returns. When opening fails or is cancelled, the engine is closed,
 * `adopt` is not called and the rejection is thrown on.
 */
export async function openWithNewEngine<T>(
  {
    createEngine,
    file,
    signal,
  }: {
    createEngine: (file: PickedFile) => PlayerEngine;
    file: PickedFile;
    signal: AbortSignal;
  },
  adopt: (engine: PlayerEngine) => T,
): Promise<T> {
  const engine = createEngine(file);
  try {
    await engine.open(file, signal);
    // It may have fired after the engine was done but before this line.
    signal.throwIfAborted();
  } catch (cause) {
    engine.close();
    throw cause;
  }
  return adopt(engine);
}
