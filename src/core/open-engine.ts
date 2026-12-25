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
 * Makes an engine, opens `file` with it while `alongside` runs, and hands the
 * engine and what `alongside` gave to `adopt` at once: nothing can cancel between
 * the last look at `signal` and `adopt`. Resolves to what `adopt` returns. When
 * either fails or is cancelled, the engine is closed without waiting for the
 * other, `adopt` is not called and the rejection is thrown on.
 */
export async function openWithNewEngine<Found, T>(
  {
    createEngine,
    file,
    signal,
    alongside,
  }: {
    createEngine: (file: PickedFile) => PlayerEngine;
    file: PickedFile;
    signal: AbortSignal;
    /** What else `adopt` needs, begun at the same time (OPEN-9). */
    alongside: () => Promise<Found>;
  },
  adopt: (engine: PlayerEngine, found: Found) => T,
): Promise<T> {
  const engine = createEngine(file);
  let found: Found;
  try {
    [found] = await Promise.all([alongside(), engine.open(file, signal)]);
    // It may have fired after both were done but before this line.
    signal.throwIfAborted();
  } catch (cause) {
    engine.close();
    throw cause;
  }
  return adopt(engine, found);
}
