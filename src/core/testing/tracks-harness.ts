import { createAppSettings } from "../app-settings.ts";
import type {
  AppStorage,
  RecordRepository,
  Repositories,
} from "../app-storage.ts";
import type { Report } from "../codes.ts";
import type { PickedFile } from "../file-access.ts";
import { liveRecord } from "../live-record.ts";
import { createNotices } from "../notices.ts";
import { read } from "../observable.ts";
import {
  createPlayer,
  type PlaybackSession,
  type PlayerController,
} from "../player.ts";
import type { AppSettings, VideoState } from "../records.ts";
import type { Reloading } from "../reloading.ts";
import { createReporter } from "../reporter.ts";
import { createSaving } from "../saving.ts";
import { DEFAULT_FONT_SIZE_PERCENT } from "../subtitles/font-size.ts";
import { DEFAULT_FRAME_RATES } from "../subtitles/frame-rate.ts";
import type { SubtitleTrack } from "../subtitles/subtitle-track.ts";
import type { TrackNumber } from "../subtitles/track-number.ts";
import type { TrackPlaceControls } from "../subtitles/track-place.ts";
import type { TrackState } from "../subtitles/track-state.ts";
import { FINGERPRINT_RULES } from "../video-fingerprint.ts";
import { createVideoStates } from "../video-states.ts";
import { FakeAppStorage } from "./fake-app-storage.ts";
import { FakeCharsetDetector } from "./fake-charset-detector.ts";
import { FakeClock } from "./fake-clock.ts";
import { FakeHasher } from "./fake-hasher.ts";
import { FakeIdGenerator } from "./fake-id-generator.ts";
import { FakePlayerEngine } from "./fake-player-engine.ts";
import { FakeTextDecoding } from "./fake-text-decoding.ts";
import { RecordingLogger } from "./recording-logger.ts";
import { srtBytes } from "./srt-file.ts";
import { namedFile } from "./video-file.ts";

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

/**
 * What a Video state holds of a track of `srtFile`: nothing was changed about
 * it, except what `fields` says.
 */
export const rememberedTrack = (
  fields: Partial<TrackState> = {},
): TrackState => ({
  fileName: "kept.srt",
  bytes: srtBytes(),
  format: "srt",
  frameRates: DEFAULT_FRAME_RATES,
  offsetMs: 0,
  fontSizePercent: DEFAULT_FONT_SIZE_PERCENT,
  encoding: null,
  visible: true,
  ...fields,
});

/** What the records held that were put, the oldest first. */
interface Written {
  readonly appSettings: AppSettings[];
  readonly videoStates: VideoState[];
}

/**
 * `repository`, which also adds to `written` what each record put into it holds:
 * the content is read back, so that it is a copy, as the storage made it.
 */
const recordingPuts = <Content>(
  repository: RecordRepository<Content>,
  written: Content[],
): RecordRepository<Content> => ({
  ...repository,
  async put(record) {
    const put = repository.put(record);
    // Read at once: the fake stores and copies at the call, before a later put.
    const stored = repository.find(record.key);
    await put;
    written.push((await stored)!.content);
  },
});

/** `storage`, whose connections also add to `written` what is put. */
const recording = (storage: AppStorage, written: Written): AppStorage => ({
  async open(): Promise<Repositories> {
    const repositories = await storage.open();
    const { appSettings, videoStates } = repositories;
    return {
      ...repositories,
      appSettings: recordingPuts(appSettings, written.appSettings),
      videoStates: recordingPuts(videoStates, written.videoStates),
    };
  },
});

/**
 * The player on the seam fakes, saving Video states and App settings as the app
 * does, with the Subtitle tracks of its Playback session.
 */
export class TracksHarness {
  /** Has no idea unless a test gives it labels. */
  readonly charsetDetector = new FakeCharsetDetector();
  readonly logger = new RecordingLogger();
  /** What is remembered of the tracks of every video opened from now on. */
  remembered: VideoState["tracks"] | null = null;
  readonly #storage = new FakeAppStorage();
  /** What the player has had written. */
  readonly #written: Written = { appSettings: [], videoStates: [] };
  readonly #hasher = new FakeHasher();
  readonly #clock = new FakeClock();
  readonly #idGenerator = new FakeIdGenerator();
  readonly #notices = createNotices();
  readonly #player: PlayerController;
  #engine: FakePlayerEngine | null = null;

  /** Wires the player as the app does; no video is open. */
  constructor() {
    const reporter = createReporter({
      logger: this.logger,
      notices: this.#notices,
    });
    const storage = recording(this.#storage, this.#written);
    // No page is there to reload, and this storage never asks for it. A test in which
    // it did would fail here.
    const reloading = {} as Pick<Reloading, "reload" | "reloadOnce">;
    const saving = createSaving({
      storage,
      reporter,
      clock: this.#clock,
      reloading,
    });
    const { sound, fontSizes, audioPreference } = createAppSettings({
      saving,
      clock: this.#clock,
      idGenerator: this.#idGenerator,
    });
    /** The decoder of old formats plays no part in the tracks. */
    const ignore = () => {};
    this.#player = createPlayer({
      createEngine: () => (this.#engine = new FakePlayerEngine()),
      sound,
      subtitleDecoding: {
        textDecoding: new FakeTextDecoding(),
        charsetDetector: this.charsetDetector,
      },
      fontSizes,
      audioPreference,
      translationSourceTypes: [],
      videoStates: createVideoStates({
        saving,
        hasher: this.#hasher,
        clock: this.#clock,
        idGenerator: this.#idGenerator,
        fingerprintRules: FINGERPRINT_RULES,
      }),
      reporter,
      oldFormats: { picked: ignore, refused: ignore, opened: ignore },
    });
  }

  /**
   * What the sessions have written about their tracks, the oldest first. A write
   * is not done at the call: let it settle before looking.
   */
  get told(): VideoState["tracks"][] {
    return this.#written.videoStates.map(({ tracks }) => tracks);
  }

  /**
   * The font sizes that the App settings have written after each choice of the
   * user, the oldest first. Let the write settle here too.
   */
  get chosenFontSizes(): AppSettings["fontSizePercent"][] {
    return this.#written.appSettings.map(
      ({ fontSizePercent }) => fontSizePercent,
    );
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
    const file = namedFile(video);
    if (this.remembered) await this.#remember(file, this.remembered);
    await this.#player.open([file, ...files]);
  }

  /**
   * Stores `tracks` as an earlier visit would have left them for `video`, past
   * the recording: this is no write of a session.
   */
  async #remember(
    video: PickedFile,
    tracks: VideoState["tracks"],
  ): Promise<void> {
    const key = await FINGERPRINT_RULES[0].compute(video, this.#hasher);
    const { videoStates, close } = await this.#storage.open();
    await videoStates.put(
      liveRecord(this.#clock, {
        id: this.#idGenerator.newId(),
        key,
        content: { speed: 1, positionMs: 0, tracks },
      }),
    );
    close();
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

/** The player with a video open that has these remembered tracks. */
export async function withRemembered(
  one: TrackState | null,
  two: TrackState | null = null,
): Promise<TracksHarness> {
  const harness = new TracksHarness();
  harness.remembered = { 1: one, 2: two };
  await harness.open();
  return harness;
}
