// What every PlayerEngine must do (QA-2). The same suite checks the `<video>`
// engine in Chrome and the fake the unit tests use, so that the fake cannot drift
// from the real thing.
//
// A real engine is never exact, so times are compared with a tolerance. How often
// it reports the time is not in the contract: that belongs to each engine
// (PLAY-18).
import { describe, onTestFinished } from "vitest";
import type {
  OneTrackHarness,
  PlayerEngineHarness,
  StartHarness,
} from "./player-engine-harness.contract.ts";
import { describeAudioTracks } from "./player-engine-audio-tracks.contract.ts";
import { describeOpening } from "./player-engine-opening.contract.ts";
import { describePlayback } from "./player-engine-playback.contract.ts";

export type { PlayerEngineHarness };

/** Gives what `setup` does, disposed of when the test ends. */
const disposed =
  <Harness extends OneTrackHarness>(
    setup: StartHarness<Harness>,
  ): StartHarness<Harness> =>
  async () => {
    const harness = await setup();
    onTestFinished(() => harness.dispose());
    return harness;
  };

/** Adds all tests but those about the Audio tracks to the suite. */
function describeOneTrack(start: StartHarness<OneTrackHarness>): void {
  /** A harness whose engine has opened the playable video. */
  const startOpened: StartHarness<OneTrackHarness> = async () => {
    const harness = await start();
    await harness.engine.open(harness.playable, new AbortController().signal);
    return harness;
  };
  describeOpening(start, startOpened);
  describePlayback(start, startOpened);
}

/** Runs the contract against one implementation; `setup` is called per test. */
export function describePlayerEngineContract(
  name: string,
  setup: () => Promise<PlayerEngineHarness>,
): void {
  const start = disposed(setup);
  describe(`${name} as PlayerEngine`, () => {
    describeOneTrack(start);
    describeAudioTracks(start);
  });
}

/** As `describePlayerEngineContract`, for an engine that cannot switch yet. */
export function describeOneTrackContract(
  name: string,
  setup: () => Promise<OneTrackHarness>,
): void {
  describe(`${name} as PlayerEngine without switching`, () => {
    describeOneTrack(disposed(setup));
  });
}
