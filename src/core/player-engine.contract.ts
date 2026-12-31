// What every PlayerEngine must do (QA-2). The same suite checks the `<video>`
// engine in Chrome and the fake the unit tests use, so that the fake cannot drift
// from the real thing.
//
// A real engine is never exact, so times are compared with a tolerance. How often
// it reports the time is not in the contract: that belongs to each engine
// (PLAY-18).
import { describe, onTestFinished } from "vitest";
import type {
  PlayerEngineHarness,
  StartHarness,
} from "./player-engine-harness.contract.ts";
import { describeAudioTracks } from "./player-engine-audio-tracks.contract.ts";
import { describeOpening } from "./player-engine-opening.contract.ts";
import { describePlayback } from "./player-engine-playback.contract.ts";

export type { PlayerEngineHarness };

/** Runs the contract against one implementation; `setup` is called per test. */
export function describePlayerEngineContract(
  name: string,
  setup: () => Promise<PlayerEngineHarness>,
): void {
  /** A harness that is disposed of when the test ends. */
  const start: StartHarness = async () => {
    const harness = await setup();
    onTestFinished(() => harness.dispose());
    return harness;
  };

  /** A harness whose engine has opened the playable video. */
  const startOpened: StartHarness = async () => {
    const harness = await start();
    await harness.engine.open(harness.playable, new AbortController().signal);
    return harness;
  };

  describe(`${name} as PlayerEngine`, () => {
    describeOpening(start, startOpened);
    describePlayback(start, startOpened);
    describeAudioTracks(start);
  });
}
