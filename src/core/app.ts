// Wires core together behind the seams it is given; the composition root calls it.
import type { AppDependencies } from "./app-dependencies.ts";
import type { App } from "./app-interface.ts";
import { createAppSettings } from "./app-settings.ts";
import { UNEXPECTED_ERROR } from "./codes.ts";
import { createCommands } from "./commands.ts";
import { createDictionaries } from "./dictionaries/dictionaries.ts";
import { dictionaryCommands } from "./dictionaries/dictionary-commands.ts";
import type { PickFiles } from "./dictionaries/dictionary-imports.ts";
import { createDictionarySources } from "./dictionaries/dictionary-sources.ts";
import { createFindAgain } from "./dictionaries/find-again.ts";
import { createRestartingStore } from "./dictionaries/restarting-store.ts";
import { followNewVersions } from "./new-version.ts";
import { createNotices } from "./notices.ts";
import { read } from "./observable.ts";
import { createOldFormats } from "./old-formats.ts";
import { createOneDialog } from "./one-dialog.ts";
import { createPanels, type PanelId } from "./panels.ts";
import { createPlayer } from "./player.ts";
import { createReloading } from "./reloading.ts";
import { createReporter } from "./reporter.ts";
import { createSaving } from "./saving.ts";
import { setVolume, stepVolume, toggleMute } from "./sound.ts";
import { createStoragePersistence } from "./storage-persistence.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";
import { FINGERPRINT_RULES } from "./video-fingerprint.ts";
import { createVideoStates } from "./video-states.ts";

export type { App, AppDependencies, PanelId };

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
  });
  appInstaller.onInstalled(() => void persistence.askAfterInstallation());
  const dictionaries = createDictionaries({
    store: dictionaryStore,
    saving,
    otherTabs: dependencies.otherTabs,
    clock,
    pickFiles,
    storageQuota,
    persistence,
    idGenerator,
    reporter,
  });
  const dictionarySources = createDictionarySources({
    dictionaries: dictionaries.enabled,
    store: createFindAgain({
      store: dictionaryStore,
      readAgain: dictionaries.readAgain,
    }),
    textDecoding,
    onDamaged: dictionaries.foundDamaged,
  });
  const oldFormats = createOldFormats({
    decoder: dependencies.conversionDecoder,
    settings,
    reporter,
    // The player is made below, and the decoder does not change before.
    player: {
      open: (files) => open(files),
      decoderArrived: () => decoderArrived(),
    },
    onFailure: (cause) => reportUnexpectedError(cause),
  });
  const { player, open, current, decoderArrived } = createPlayer({
    oldFormats,
    createEngine: (file) => dependencies.createEngine(file),
    sound,
    subtitleDecoding: { textDecoding, charsetDetector },
    fontSizes: settings.fontSizes,
    audioPreference: settings.audioPreference,
    translationSourceTypes: [
      dictionarySources,
      ...dependencies.translationSourceTypes,
    ],
    reporter,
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
      "play.set-audio-track": ({ number }) => current()?.setAudioTrack(number),
      "play.next-audio-track": () => current()?.nextAudioTrack(),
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
      ...oldFormats.commands,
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
      "sub.set-offset": ({ track, ms }) => placeOf(track)?.setOffset(ms),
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
    oldFormats: oldFormats.view,
    notices,
    uiStarted() {
      void saving.opened.then((storage) => {
        if (storage) reloading.started();
      });
    },
    fileMissing: () => void reloading.reloadOnce("missing-file"),
    reportUnexpectedError,
    pageHidden: () => void current()?.save(),
    pageVisible: () => void dictionaries.readAgain(),
  };
}
