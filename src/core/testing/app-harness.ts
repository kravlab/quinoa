import { createApp, type App } from "../app.ts";
import type { Report } from "../codes.ts";
import type { DictionaryRow } from "../dictionaries/dictionary-list.ts";
import type { PickedFile } from "../file-access.ts";
import type { LogEntry } from "../logger.ts";
import { read } from "../observable.ts";
import type { OpenFailure, PlaybackSession } from "../player.ts";
import type { SubtitleTrack } from "../subtitles/subtitle-track.ts";
import type { TrackNumber } from "../subtitles/track-number.ts";
import type { TranslationSourceType } from "../translation/translation-source.ts";
import { FINGERPRINT_RULES } from "../video-fingerprint.ts";
import { FakeAppInstaller } from "./fake-app-installer.ts";
import { FakeAppStorage } from "./fake-app-storage.ts";
import { FakeAppUpdates } from "./fake-app-updates.ts";
import { FakeCharsetDetector } from "./fake-charset-detector.ts";
import { FakeClock } from "./fake-clock.ts";
import { FakeConversionDecoder } from "./fake-conversion-decoder.ts";
import { FakeDictionaryStore } from "./fake-dictionary-store.ts";
import { FakeFileAccess } from "./fake-file-access.ts";
import { FakeFullscreen } from "./fake-fullscreen.ts";
import { FakeHasher } from "./fake-hasher.ts";
import { FakeIdGenerator } from "./fake-id-generator.ts";
import { FakeOtherTabs } from "./fake-other-tabs.ts";
import { FakePlayerEngine, type OpenOutcome } from "./fake-player-engine.ts";
import { FakeReloadMemory } from "./fake-reload-memory.ts";
import { FakeStorageQuota } from "./fake-storage-quota.ts";
import { FakeTextDecoding } from "./fake-text-decoding.ts";
import { RecordingLogger } from "./recording-logger.ts";
import { trackOf, trackOrNullOf } from "./tracks-harness.ts";
import { namedFile } from "./video-file.ts";

/** Lets everything that waits only for settled promises run (core has no timers). */
export async function settled(): Promise<void> {
  for (let turn = 0; turn < 100; turn++) await Promise.resolve();
}

/** The app on fakes, with what a test needs to drive it and to see its state. */
export class AppHarness {
  readonly fileAccess = new FakeFileAccess();
  readonly textDecoding = new FakeTextDecoding();
  /** Has no idea unless a test gives it labels. */
  readonly charsetDetector = new FakeCharsetDetector();
  readonly hasher = new FakeHasher();
  readonly appInstaller = new FakeAppInstaller();
  readonly logger = new RecordingLogger();
  /**
   * The log entries of the build version. They are not in `logger`: every start
   * makes one (BUILD-23), and a test that nothing was logged means nothing else.
   */
  readonly versionEntries: LogEntry[] = [];
  /** Every engine the app has asked for, oldest first. */
  readonly engines: FakePlayerEngine[] = [];
  readonly app: App;
  readonly fullscreen: FakeFullscreen;
  readonly storage: FakeAppStorage;
  readonly clock: FakeClock;
  readonly idGenerator: FakeIdGenerator;
  readonly dictionaryStore: FakeDictionaryStore;
  readonly storageQuota: FakeStorageQuota;
  readonly appUpdates: FakeAppUpdates;
  readonly otherTabs: FakeOtherTabs;
  readonly conversionDecoder: FakeConversionDecoder;
  #reloads = 0;
  readonly #outcomes: OpenOutcome[] = [];

  /**
   * Wires the app to the fakes; each engine takes the outcome queued next. A
   * test about a browser without fullscreen gives its own `fullscreen`, and one
   * about translations the types of their sources. A harness on the `storage` of
   * another one is a later visit of the same user; with its `dictionaryStore` too,
   * the imported dictionaries are there, and with its `clock` and `idGenerator`,
   * time goes on and no id comes twice. One with a newer rule
   * in `fingerprintRules` is a visit after an update of the app, and one with the
   * `reloadMemory` of another one is the same tab after a reload. Harnesses with
   * the same `appUpdates` are tabs of one browser, which reach each other when
   * their `otherTabs` are on the same FakeTabs.
   */
  constructor({
    fullscreen = new FakeFullscreen(),
    translationSourceTypes = [],
    storage = new FakeAppStorage(),
    clock = new FakeClock(),
    idGenerator = new FakeIdGenerator(),
    fingerprintRules = FINGERPRINT_RULES,
    dictionaryStore = new FakeDictionaryStore(),
    storageQuota = new FakeStorageQuota(),
    reloadMemory = new FakeReloadMemory(),
    appUpdates = new FakeAppUpdates(),
    otherTabs = new FakeOtherTabs(),
    conversionDecoder = new FakeConversionDecoder({ state: "present" }),
  }: {
    fullscreen?: FakeFullscreen;
    translationSourceTypes?: readonly TranslationSourceType[];
    storage?: FakeAppStorage;
    dictionaryStore?: FakeDictionaryStore;
    storageQuota?: FakeStorageQuota;
    clock?: FakeClock;
    idGenerator?: FakeIdGenerator;
    fingerprintRules?: typeof FINGERPRINT_RULES;
    reloadMemory?: FakeReloadMemory;
    appUpdates?: FakeAppUpdates;
    otherTabs?: FakeOtherTabs;
    conversionDecoder?: FakeConversionDecoder;
  } = {}) {
    this.fullscreen = fullscreen;
    this.storage = storage;
    this.clock = clock;
    this.idGenerator = idGenerator;
    this.dictionaryStore = dictionaryStore;
    this.storageQuota = storageQuota;
    this.appUpdates = appUpdates;
    this.otherTabs = otherTabs;
    this.conversionDecoder = conversionDecoder;
    this.app = createApp(
      {
        dictionaryStore,
        storageQuota,
        appUpdates,
        otherTabs,
        conversionDecoder,
        fullscreen,
        translationSourceTypes,
        storage,
        clock,
        idGenerator,
        fileAccess: this.fileAccess,
        textDecoding: this.textDecoding,
        charsetDetector: this.charsetDetector,
        hasher: this.hasher,
        appInstaller: this.appInstaller,
        createEngine: () => {
          const engine = new FakePlayerEngine(this.#outcomes.shift());
          this.engines.push(engine);
          return engine;
        },
        buildVersion: "0123abc",
        logger: {
          log: (entry) => {
            if (entry.code === "build.version") this.versionEntries.push(entry);
            else this.logger.log(entry);
          },
        },
        reloadPage: () => void (this.#reloads += 1),
        reloadMemory,
      },
      fingerprintRules,
    );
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
    return this.trackOrNull(1);
  }

  /** The loaded track of this number; null while there is none. */
  trackOrNull(number: TrackNumber): SubtitleTrack | null {
    return trackOrNullOf(this.playbackSession, number);
  }

  /** The track of this number, which the test expects to be loaded. */
  track(number: TrackNumber): SubtitleTrack {
    return trackOf(this.playbackSession, number);
  }

  /** What the empty video area shows. */
  get openFailure(): OpenFailure | null {
    return read(this.app.player.openFailure);
  }

  /** The list of the dictionaries. */
  get dictionaries(): readonly DictionaryRow[] {
    return read(this.app.dictionaries.list);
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
   * but what the test holds up. A name stands for a file of that name, whose
   * bytes come from it: the same name is the same video.
   */
  async open(...files: (string | PickedFile)[]): Promise<void> {
    this.fileAccess.nextPick(
      files.map((file) => (typeof file === "string" ? namedFile(file) : file)),
    );
    this.app.commands.run({ id: "app.open-file" });
    await settled();
  }

  /** Runs the command that imports dictionaries, as `open` runs the Open command. */
  async importDictionaries(...files: PickedFile[]): Promise<void> {
    this.fileAccess.nextPick(files);
    this.app.commands.run({ id: "dict.import" });
    await settled();
  }

  /**
   * Runs the command that picks a file for a track, picking this one, and waits
   * as `open` does.
   */
  async pickFile(track: TrackNumber, file: PickedFile): Promise<void> {
    this.fileAccess.nextPick([file]);
    this.app.commands.run({ id: "sub.pick-file", args: { track } });
    await settled();
  }
}
