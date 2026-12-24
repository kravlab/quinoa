// What a test of the PlayerEngine contract is given. In a file of its own, so
// that no part of the contract imports the file that puts the parts together.
import type { PickedFile } from "./file-access.ts";
import type {
  EngineContainer,
  PictureSize,
  PlayerEngine,
} from "./player-engine.ts";

/** An engine that has opened nothing yet, with what the contract needs. */
export interface PlayerEngineHarness {
  readonly engine: PlayerEngine;
  /** A video at least 2 s long. */
  readonly playable: PickedFile;
  /** The size of the picture of the playable video. */
  readonly playableSize: PictureSize;
  /** A file that can be read but is no video the engine can play. */
  readonly unplayable: PickedFile;
  /** A video whose bytes can no longer be read. */
  readonly unreadable: PickedFile;
  readonly container: EngineContainer;
  /** How many surfaces of the engine are in `container`. */
  surfaceCount(): number;
  /** Really waits, or moves the time of a fake on. */
  letTimePass(ms: number): Promise<void>;
  /** Frees what the harness and its engine hold; called after every test. */
  dispose(): void | Promise<void>;
}

/** Gives a harness that is disposed of when the test ends. */
export type StartHarness = () => Promise<PlayerEngineHarness>;
