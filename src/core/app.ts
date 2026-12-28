// Wires core together behind the seams it is given; the composition root calls it.
import type { AppDependencies } from "./app-dependencies.ts";
import { createAppSettings } from "./app-settings.ts";
import { UNEXPECTED_ERROR } from "./codes.ts";
import { createCommands, type Commands } from "./commands.ts";
import {
  createDictionaries,
  type DictionariesView,
} from "./dictionaries/dictionaries.ts";
import { dictionaryCommands } from "./dictionaries/dictionary-commands.ts";
import type { PickFiles } from "./dictionaries/dictionary-imports.ts";
import { createDictionarySources } from "./dictionaries/dictionary-sources.ts";
import { createRestartingStore } from "./dictionaries/restarting-store.ts";
import type { Fullscreen } from "./fullscreen.ts";
import { followNewVersions } from "./new-version.ts";
import { createNotices, type Notice } from "./notices.ts";
import { read, type Observable } from "./observable.ts";
import { createOneDialog } from "./one-dialog.ts";
import { createPanels, type PanelId } from "./panels.ts";
import { createPlayer, type Player } from "./player.ts";
import { createReloading } from "./reloading.ts";
import { createReporter } from "./reporter.ts";
import { createSaving } from "./saving.ts";
import { setVolume, stepVolume, toggleMute } from "./sound.ts";
import { createStoragePersistence } from "./storage-persistence.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";
import type { UiChoice } from "./ui-choice.ts";
import { FINGERPRINT_RULES } from "./video-fingerprint.ts";
import { createVideoStates } from "./video-states.ts";

export type { AppDependencies, PanelId };

/** Everything the UI reads and does goes through this (ARCH-7). */
export interface App {
  readonly commands: Commands;
  readonly player: Player;
  /** What the UI may read of it: entering and leaving go through commands. */
  readonly fullscreen: Pick<Fullscreen, "available" | "active">;
  /** The panel open over the video (UI-9); null while there is none. */
  readonly openPanel: Observable<PanelId | null>;
  /** The UI that the user has chosen; another one applies at the next start (UI-3). */
  readonly uiChoice: Observable<UiChoice>;
  /**
   * The UI choice to start with: the stored one, or "auto" when it cannot be read
   * within 1 s (UI-2). It never rejects.
   */
  readonly uiChoiceAtStart: Promise<UiChoice>;
  /** The commit that was built, which About shows (UI-4). */
  readonly buildVersion: string;
  readonly dictionaries: DictionariesView;
  readonly notices: {
    readonly visible: Observable<readonly Notice[]>;
    /** Removes the Notice the user closed; an unknown id changes nothing. */
    close(id: number): void;
  };
  /** Call it when the UI is shown, which a start needs to succeed (BUILD-15). */
  uiStarted(): void;
  /**
   * Call it when a file of the app cannot be loaded, which a reload may repair
   * (BUILD-15); the failure itself still goes to `reportUnexpectedError`.
   */
  fileMissing(): void;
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
    appInstaller,
    appUpdates,
    storage,
    hasher,
    clock,
    idGenerator,
    logger,
    buildVersion,
  } = dependencies;
  const notices = createNotices();
  const reporter = createReporter({ logger, notices });
  // Before all else, so that the log of every start begins with it (BUILD-23).
  reporter.report({ code: "build.version", params: { version: buildVersion } });
  const reloading = createReloading({
    clock,
    memory: dependencies.reloadMemory,
    // `current` is not there yet, but nothing reloads before this function ends.
    save: () => current()?.save(),
    appUpdates,
    reporter,
    reloadPage: () => dependencies.reloadPage(),
  });
  const saving = createSaving({
    storage,
    reporter,
    notices,
    clock,
    reloading,
  });
  const settings = createAppSettings({ saving, clock, idGenerator });
  const { sound, changeSound } = settings;
  const inOneDialog = createOneDialog();
  /** Shows the dialog that takes several files. */
  const pickFiles: PickFiles = (use) =>
    inOneDialog(() => fileAccess.pick(), use);
  const dictionaryStore = createRestartingStore({
    store: dependencies.dictionaryStore,
    // The user sees nothing of a crash that did not matter (DICT-20).
    onCrash: (cause) => reporter.logOnly(UNEXPECTED_ERROR, cause),
  });
  const { storageQuota } = dependencies;
  const persistence = createStoragePersistence({
    storageQuota,
    reporter,
    notices,
  });
  // For as long as the page lives, so nothing ends it.
  appInstaller.onInstalled(() => void persistence.askAfterInstallation());
  const dictionaries = createDictionaries({
    store: dictionaryStore,
    entries: settings.dictionaryEntries,
    pickFiles,
    storageQuota,
    persistence,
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
    fontSizes: settings.fontSizes,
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

  followNewVersions({
    appUpdates,
    playbackSession: player.playbackSession,
    reporter,
    notices,
    reloading,
  });

  /** Reports a failure without a typed code (ERR-14); a page about to go only logs. */
  const reportUnexpectedError = (cause: unknown) =>
    reloading.begun()
      ? reporter.logOnly(UNEXPECTED_ERROR, cause)
      : reporter.report(UNEXPECTED_ERROR, cause);

  const panels = createPanels({
    abandonPopUp: () => current()?.popUp.abandon(),
  });

  /** Lets the user pick files and opens the video among them. */
  const openFile = () => pickFiles(open);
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
        if (read(panels.open)) return panels.close();
        if (read(fullscreen.active)) return fullscreen.leave();
      },
      "app.open-file": openFile,
      "app.set-ui": ({ ui }) => settings.changeUi(ui),
      // No await before `prompt`: a browser allows it only during a user gesture.
      "app.install": () => appInstaller.prompt(),
      "app.reload": () => reloading.reload(),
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
      ...panels.commands,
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
    // Installing works only while the browser offers it (BUILD-19).
    { "app.install": appInstaller.available },
  );

  return {
    commands,
    player,
    fullscreen: {
      available: fullscreen.available,
      active: fullscreen.active,
    },
    openPanel: panels.open,
    uiChoice: settings.uiChoice,
    uiChoiceAtStart: settings.uiChoiceAtStart,
    buildVersion,
    dictionaries: dictionaries.view,
    notices,
    uiStarted() {
      void saving.opened.then((storage) => {
        if (storage) reloading.started();
      });
    },
    fileMissing: () => void reloading.reloadOnce("missing-file"),
    reportUnexpectedError,
    pageHidden: () => void current()?.save(),
  };
}
