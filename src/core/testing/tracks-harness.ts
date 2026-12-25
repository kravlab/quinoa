import type { Report } from "../codes.ts";
import type { PickedFile } from "../file-access.ts";
import { createNotices } from "../notices.ts";
import { read } from "../observable.ts";
import {
  createPlayer,
  type PlaybackSession,
  type PlayerController,
} from "../player.ts";
import { createReporter } from "../reporter.ts";
import type { SubtitleTrack } from "../subtitles/subtitle-track.ts";
import type { TrackNumber } from "../subtitles/track-number.ts";
import type { TrackPlaceControls } from "../subtitles/track-place.ts";
import { FakeCharsetDetector } from "./fake-charset-detector.ts";
import { FakePickedFile } from "./fake-picked-file.ts";
import { FakePlayerEngine } from "./fake-player-engine.ts";
import { FakeTextDecoding } from "./fake-text-decoding.ts";
import { RecordingLogger } from "./recording-logger.ts";

/** The texts of the Cues of a track that are active now. */
export const activeTexts = (track: SubtitleTrack): string[] =>
  read(track.activeCues).map(({ runs }) =>
    runs.map(({ text }) => text).join(""),
  );

/** The track of this number in `session`; null while there is none. */
export const trackOrNullOf = (
  session: PlaybackSession | null,
  number: TrackNumber,
): SubtitleTrack | null => session && read(session.tracks[number]);

/** The track of this number, which the test expects to be loaded. */
export function trackOf(
  session: PlaybackSession | null,
  number: TrackNumber,
): SubtitleTrack {
  const track = trackOrNullOf(session, number);
  if (!track) throw new Error(`Track ${number} is not loaded.`);
  return track;
}

/** The player on fakes, with the Subtitle tracks of its Playback session. */
export class TracksHarness {
  /** Has no idea unless a test gives it labels. */
  readonly charsetDetector = new FakeCharsetDetector();
  readonly logger = new RecordingLogger();
  readonly #notices = createNotices();
  readonly #player: PlayerController;
  #engine: FakePlayerEngine | null = null;

  /** Wires the player to the fakes; no video is open. */
  constructor() {
    this.#player = createPlayer({
      createEngine: () => (this.#engine = new FakePlayerEngine()),
      subtitleDecoding: {
        textDecoding: new FakeTextDecoding(),
        charsetDetector: this.charsetDetector,
      },
      translationSourceTypes: [],
      reporter: createReporter({ logger: this.logger, notices: this.#notices }),
      notices: this.#notices,
    });
  }

  /** The visible Notices without their ids, newest first. */
  get notices(): Report[] {
    return read(this.#notices.visible).map(
      ({ code, params }) => ({ code, params }) as Report,
    );
  }

  /** The open Playback session, which the test expects to be there. */
  get session(): PlaybackSession {
    const session = read(this.#player.player.playbackSession);
    if (!session) throw new Error("No Playback session is open.");
    return session;
  }

  /** What can be done with one track of the open Playback session. */
  place(number: TrackNumber): TrackPlaceControls {
    const controls = this.#player.current();
    if (!controls) throw new Error("No Playback session is open.");
    return controls.trackPlaces[number];
  }

  /** The loaded track of this number; null while there is none. */
  trackOrNull(number: TrackNumber): SubtitleTrack | null {
    return trackOrNullOf(this.session, number);
  }

  /** The track of this number, which the test expects to be loaded. */
  track(number: TrackNumber): SubtitleTrack {
    return trackOf(this.session, number);
  }

  /** Opens a new video, which replaces the open one, with these other files. */
  async open(video = "film.mp4", ...files: PickedFile[]): Promise<void> {
    await this.#player.open([new FakePickedFile(video), ...files]);
  }

  /** Moves the video, which stays paused. */
  seekTo(ms: number): void {
    if (!this.#engine) throw new Error("No video has been opened.");
    this.#engine.seekTo(ms);
  }
}

/** The player with a video open that has no Subtitle track. */
export async function withSession(): Promise<TracksHarness> {
  const harness = new TracksHarness();
  await harness.open();
  return harness;
}
