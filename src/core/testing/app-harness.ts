import { createApp, type App } from "../app.ts";
import type { Report } from "../codes.ts";
import type { PickedFile } from "../file-access.ts";
import { read } from "../observable.ts";
import type { OpenFailure, PlaybackSession } from "../player.ts";
import type { SubtitleTrack } from "../subtitles/subtitle-track.ts";
import { FakeFileAccess } from "./fake-file-access.ts";
import { FakeFullscreen } from "./fake-fullscreen.ts";
import { FakePickedFile } from "./fake-picked-file.ts";
import { FakePlayerEngine, type OpenOutcome } from "./fake-player-engine.ts";
import { FakeTextDecoding } from "./fake-text-decoding.ts";
import { RecordingLogger } from "./recording-logger.ts";

/** Lets everything that waits only for settled promises run (core has no timers). */
export async function settled(): Promise<void> {
  for (let turn = 0; turn < 20; turn++) await Promise.resolve();
}

/** The app on fakes, with what a test needs to drive it and to see its state. */
export class AppHarness {
  readonly fileAccess = new FakeFileAccess();
  readonly textDecoding = new FakeTextDecoding();
  readonly logger = new RecordingLogger();
  /** Every engine the app has asked for, oldest first. */
  readonly engines: FakePlayerEngine[] = [];
  readonly app: App;
  readonly fullscreen: FakeFullscreen;
  #reloads = 0;
  readonly #outcomes: OpenOutcome[] = [];

  /**
   * Wires the app to the fakes; each engine takes the outcome queued next. A
   * test about a browser without fullscreen gives its own `fullscreen`.
   */
  constructor({ fullscreen = new FakeFullscreen() } = {}) {
    this.fullscreen = fullscreen;
    this.app = createApp({
      fullscreen,
      fileAccess: this.fileAccess,
      textDecoding: this.textDecoding,
      createEngine: () => {
        const engine = new FakePlayerEngine(this.#outcomes.shift());
        this.engines.push(engine);
        return engine;
      },
      logger: this.logger,
      reloadPage: () => void (this.#reloads += 1),
    });
  }

  /** How many times the page was reloaded. */
  get reloads(): number {
    return this.#reloads;
  }

  /** The open Playback session. */
  get playbackSession(): PlaybackSession | null {
    return read(this.app.player.playbackSession);
  }

  /** Track 1 of the open Playback session; null while there is none. */
  get track1(): SubtitleTrack | null {
    const session = this.playbackSession;
    return session && read(session.track1);
  }

  /** What the empty video area shows. */
  get openFailure(): OpenFailure | null {
    return read(this.app.player.openFailure);
  }

  /** The visible Notices without their ids, newest first. */
  get notices(): Report[] {
    return read(this.app.notices.visible).map(
      ({ code, params }) => ({ code, params }) as Report,
    );
  }

  /** The engine asked for last. */
  get engine(): FakePlayerEngine {
    const engine = this.engines.at(-1);
    if (!engine) throw new Error("The app has asked for no engine.");
    return engine;
  }

  /** Queues how the next engine opens its video; by default it opens. */
  nextOpen(outcome: OpenOutcome): void {
    this.#outcomes.push(outcome);
  }

  /**
   * Runs the Open command, picking these files, and waits until nothing goes on
   * but what the test holds up. A name stands for an empty file of that name.
   */
  async open(...files: (string | PickedFile)[]): Promise<void> {
    this.fileAccess.nextPick(
      files.map((file) =>
        typeof file === "string" ? new FakePickedFile(file) : file,
      ),
    );
    this.app.commands.run({ id: "app.open-file" });
    await settled();
  }
}
