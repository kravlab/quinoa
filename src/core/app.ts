// Wires core together behind the seams it is given; the composition root calls it.
import { createAppSettings } from "./app-settings.ts";
import type { AppStorage } from "./app-storage.ts";
import { UNEXPECTED_ERROR } from "./codes.ts";
import { createCommands, type Commands } from "./commands.ts";
import type { CharsetDetector } from "./charset-detector.ts";
import type { Clock } from "./clock.ts";
import {
  createDictionaries,
  type DictionariesView,
} from "./dictionaries/dictionaries.ts";
import { dictionaryCommands } from "./dictionaries/dictionary-commands.ts";
import type { PickFiles } from "./dictionaries/dictionary-imports.ts";
import { createDictionarySources } from "./dictionaries/dictionary-sources.ts";
import type { DictionaryStore } from "./dictionaries/dictionary-store.ts";
import { createRestartingStore } from "./dictionaries/restarting-store.ts";
import type { FileAccess, PickedFile } from "./file-access.ts";
import type { Fullscreen } from "./fullscreen.ts";
import type { Hasher } from "./hasher.ts";
import type { IdGenerator } from "./id-generator.ts";
import type { Logger } from "./logger.ts";
import { createNotices, type Notice } from "./notices.ts";
import { createValue, read, type Observable } from "./observable.ts";
import { createOneDialog } from "./one-dialog.ts";
import type { PlayerEngine } from "./player-engine.ts";
import { createPlayer, type Player } from "./player.ts";
import { createReporter } from "./reporter.ts";
import { createSaving } from "./saving.ts";
import type { PlaybackSessionControls } from "./session.ts";
import { setVolume, stepVolume, toggleMute } from "./sound.ts";
import type { StorageQuota } from "./storage-quota.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";
import type { TextDecoding } from "./text-decoding.ts";
import type { TranslationSourceType } from "./translation/translation-source.ts";
import { FINGERPRINT_RULES } from "./video-fingerprint.ts";
import { createVideoStates } from "./video-states.ts";

/** How long a reload waits for the last write. */
const LONGEST_SAVE_MS = 1000;

/** What core needs from outside. */
export interface AppDependencies {
  readonly fileAccess: FileAccess;
  /** Picks the engine for a file (ARCH-11). Every call gives a new engine. */
  createEngine(file: PickedFile): PlayerEngine;
  /** Reads the bytes of subtitle files as text (ARCH-15). */
  readonly textDecoding: TextDecoding;
  /** Guesses the encoding of a subtitle file (ARCH-15). */
  readonly charsetDetector: CharsetDetector;
  /**
   * What the registry of ARCH-16 has besides the imported dictionaries, whose Tabs
   * come first; in the order of the Tabs.
   */
  readonly translationSourceTypes: readonly TranslationSourceType[];
  /** Imports dictionaries and keeps them between visits (ARCH-24). */
  readonly dictionaryStore: DictionaryStore;
  /** What the browser lets the app keep (ARCH-19). */
  readonly storageQuota: StorageQuota;
  readonly fullscreen: Fullscreen;
  /** Where the app records are kept between visits (STORE-1). */
  readonly storage: AppStorage;
  /** Digests what tells one video from another (OPEN-9). */
  readonly hasher: Hasher;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
  readonly logger: Logger;
  /** Loads the app anew, which drops all of its state. */
  reloadPage(): void;
}

/** A panel over the video: the dictionary settings. */
export type PanelId = "dictionaries";

/** Everything the UI reads and does goes through this (ARCH-7). */
export interface App {
  readonly commands: Commands;
  readonly player: Player;
  /** What the UI may read of it: entering and leaving go through commands. */
  readonly fullscreen: Pick<Fullscreen, "available" | "active">;
  /** The panel open over the video (UI-9); null while there is none. */
  readonly openPanel: Observable<PanelId | null>;
  readonly dictionaries: DictionariesView;
  readonly notices: {
    readonly visible: Observable<readonly Notice[]>;
    /** Removes the Notice the user closed; an unknown id changes nothing. */
    close(id: number): void;
  };
  /** For the global handlers of failures that no command caused (ERR-14). */
  reportUnexpectedError(cause: unknown): void;
  /**
   * Call it when the page becomes hidden or is about to be left, which may be the
   * last that is heard of it: it saves the open video (STORE-11).
   */
  pageHidden(): void;
}

/**
 * An app with no video open. The rules of the Video fingerprint are its own
 * unless a test gives others (OPEN-11).
 */
export function createApp(
  dependencies: AppDependencies,
  fingerprintRules = FINGERPRINT_RULES,
): App {
  const {
    fileAccess,
    textDecoding,
    charsetDetector,
    fullscreen,
    storage,
    hasher,
    clock,
    idGenerator,
    logger,
  } = dependencies;
  const notices = createNotices();
  const reporter = createReporter({ logger, notices });
  const saving = createSaving({ storage, reporter, notices });
  const { sound, changeSound, fontSizes, dictionaryEntries } =
    createAppSettings({ saving, clock, idGenerator });
  const inOneDialog = createOneDialog();
  /** Shows the dialog that takes several files. */
  const pickFiles: PickFiles = (use) =>
    inOneDialog(() => fileAccess.pick(), use);
  const dictionaryStore = createRestartingStore({
    store: dependencies.dictionaryStore,
    // The user sees nothing of a crash that did not matter (DICT-20).
    onCrash: (cause) => reporter.logOnly(UNEXPECTED_ERROR, cause),
  });
  const dictionaries = createDictionaries({
    store: dictionaryStore,
    entries: dictionaryEntries,
    pickFiles,
    storageQuota: dependencies.storageQuota,
    idGenerator,
    reporter,
    notices,
  });
  const dictionarySources = createDictionarySources({
    dictionaries: dictionaries.enabled,
    store: dictionaryStore,
    textDecoding,
    onDamaged: dictionaries.foundDamaged,
  });
  const { player, open, current } = createPlayer({
    createEngine: (file) => dependencies.createEngine(file),
    sound,
    subtitleDecoding: { textDecoding, charsetDetector },
    fontSizes,
    translationSourceTypes: [
      dictionarySources,
      ...dependencies.translationSourceTypes,
    ],
    reporter,
    notices,
    videoStates: createVideoStates({
      saving,
      hasher,
      clock,
      idGenerator,
      fingerprintRules,
    }),
  });

  /** Reports a failure without a typed code (ERR-14). */
  const reportUnexpectedError = (cause: unknown) =>
    reporter.report(UNEXPECTED_ERROR, cause);

  const openPanel = createValue<PanelId | null>(null);
  /** Closes the panel, whichever is open. */
  const closePanel = () => openPanel.set(null);

  /** Lets the user pick files and opens the video among them. */
  const openFile = () => pickFiles(open);
  /**
   * Saves the session and reloads once that has ended, in success or not
   * (ERR-15). A write that hangs must not keep the user from reloading.
   */
  const saveBeforeReload = async ({ save }: PlaybackSessionControls) => {
    await new Promise<void>((resolve) => {
      const cancel = clock.after(LONGEST_SAVE_MS, resolve);
      void save().then(() => {
        cancel();
        resolve();
      });
    });
    dependencies.reloadPage();
  };
  /** The place of this track in the session open now; none without a session. */
  const placeOf = (track: TrackNumber) => current()?.trackPlaces[track];

  const commands = createCommands(
    {
      "play.toggle": () => current()?.toggle(),
      "play.stop": () => current()?.stop(),
      "play.seek-to": ({ ms }) => current()?.seekTo(ms),
      "play.seek-step": ({ ms }) => current()?.seekStep(ms),
      "play.set-speed": ({ speed }) => current()?.setSpeed(speed),
      "play.speed-step": ({ steps }) => current()?.stepSpeed(steps),
      "play.set-volume": ({ volume }) => changeSound(() => setVolume(volume)),
      "play.volume-step": ({ delta }) =>
        changeSound((sound) => {
          const { volume, muted } = stepVolume(sound, delta);
          // Only a step up says something about mute (PLAY-23). The App settings
          // must know, as the stored mute may not be there yet.
          return delta > 0 ? { volume, muted } : { volume };
        }),
      "play.toggle-mute": () => changeSound(toggleMute),
      "play.retry": () => current()?.retry(),
      // No await before `enter`: a browser allows it only during a user gesture.
      "play.toggle-fullscreen": () => {
        if (!fullscreen.available) return;
        return read(fullscreen.active)
          ? fullscreen.leave()
          : fullscreen.enter();
      },
      // One press does only the first of these that there is to do (PLAY-16).
      "app.escape": () => {
        const popUp = current()?.popUp;
        if (popUp?.isOpen()) return popUp.close();
        if (read(openPanel)) return closePanel();
        if (read(fullscreen.active)) return fullscreen.leave();
      },
      "app.close-panel": closePanel,
      "app.open-file": openFile,
      "app.reload": () => {
        const session = current();
        if (!session) return dependencies.reloadPage();
        return saveBeforeReload(session);
      },
      "sub.pick-file": ({ track }) => {
        // The place of the session open now: once that one is replaced, its
        // places load nothing.
        const place = placeOf(track);
        if (!place) return;
        return inOneDialog(
          () => fileAccess.pickOne(),
          (file) => (file ? place.load(file) : undefined),
        );
      },
      "sub.unload": ({ track }) => placeOf(track)?.unload(),
      "sub.toggle-visible": ({ track }) => placeOf(track)?.toggleVisible(),
      "sub.set-font-size": ({ track, percent }) =>
        placeOf(track)?.setFontSize(percent),
      "sub.set-encoding": ({ track, encoding }) =>
        placeOf(track)?.setEncoding(encoding),
      "sub.open-encoding": ({ track }) => placeOf(track)?.openEncoding(),
      "pop.open": ({ word }) => current()?.popUp.open(word),
      "pop.close": () => current()?.popUp.close(),
      "pop.retry-lookup": ({ dictionary }) =>
        current()?.popUp.retryLookup(dictionary),
      "dict.open-settings": () => {
        current()?.popUp.abandon();
        openPanel.set("dictionaries");
      },
      ...dictionaryCommands(dictionaries),
      "sub.set-frame-rate": ({ track, side, fps }) =>
        placeOf(track)?.setFrameRate(side, fps),
      "sub.offset-step": ({ track, ms }) => placeOf(track)?.stepOffset(ms),
      "sub.offset-reset": ({ track }) => placeOf(track)?.resetOffset(),
      "cue.previous": () => current()?.moveToCue("previous"),
      "cue.next": () => current()?.moveToCue("next"),
      "cue.start-of-current": () => current()?.moveToCue("start-of-current"),
    },
    {
      started: () => {
        // An unexpected error has no operation of its own, so any command that
        // completes ends its series (ERR-21).
        const attempt = reporter.attempt("app.unexpected-error");
        return {
          completed: () => attempt.succeeded(),
          failed: reportUnexpectedError,
        };
      },
    },
  );

  return {
    commands,
    player,
    fullscreen: {
      available: fullscreen.available,
      active: fullscreen.active,
    },
    openPanel,
    dictionaries: dictionaries.view,
    notices,
    reportUnexpectedError,
    pageHidden: () => void current()?.save(),
  };
}
