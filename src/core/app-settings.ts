// The App settings of the running app (STORE-2): the stored ones once they are
// there, with what the user changes, each change written at once (STORE-10).
import type { AudioPreferenceMemory } from "./audio/audio-preference.ts";
import type { Clock } from "./clock.ts";
import type { IdGenerator } from "./id-generator.ts";
import { liveRecord } from "./live-record.ts";
import { createValue, type Observable } from "./observable.ts";
import { APP_SETTINGS_KEY, type AppSettings } from "./records.ts";
import type { Saving } from "./saving.ts";
import { DEFAULT_SOUND, type Sound } from "./sound.ts";
import {
  DEFAULT_FONT_SIZE_PERCENT,
  type FontSizeMemory,
} from "./subtitles/font-size.ts";
import type { UiChoice } from "./ui-choice.ts";
import { within } from "./within.ts";

/** How long a start waits for the stored UI choice (UI-2). */
const LONGEST_WAIT_FOR_UI_MS = 1000;

/** What holds until the user has chosen anything. */
const NOTHING_CHOSEN: AppSettings = {
  volume: null,
  muted: DEFAULT_SOUND.muted,
  ui: "auto",
  fontSizePercent: { 1: null, 2: null },
};

/** Whether nobody could hear a difference between the two. */
const isSameSound = (one: Sound, other: Sound) =>
  one.volume === other.volume && one.muted === other.muted;

/** The settings with what the user chose put in. */
type Change = (settings: AppSettings) => AppSettings;

/** The App settings as the app uses them. */
export interface AppSettingsController {
  /** The volume and mute that every video is played with (PLAY-26). */
  readonly sound: Observable<Sound>;
  /**
   * Sets those parts of the sound that `change` gives, also while no video is
   * open; the engine of the open one gets it at once. A sound that stays the
   * same is no choice: it is neither kept nor written.
   */
  changeSound(change: (sound: Sound) => Partial<Sound>): void;
  /** Which UI to load at a start (UI-2). */
  readonly uiChoice: Observable<UiChoice>;
  /**
   * The stored choice once it is read, or "auto" when that takes too long or
   * fails (UI-2). It never rejects.
   */
  readonly uiChoiceAtStart: Promise<UiChoice>;
  /**
   * Sets that choice; the one that holds already is not written again. Before the
   * stored one is read, every choice counts, also "auto", which holds until then.
   */
  changeUi(choice: UiChoice): void;
  /** The size last chosen for each track, for the tracks to come (STORE-2). */
  readonly fontSizes: FontSizeMemory;
  /** What the Audio track chosen last was called, for the videos to come. */
  readonly audioPreference: AudioPreferenceMemory;
  /**
   * Whether the user has yet to be asked about the decoder of old video formats:
   * the stored settings are read and hold no answer. false also while they cannot
   * be read, as an answer could not be remembered.
   */
  readonly decoderQuestionOpen: Observable<boolean>;
  /** Keeps that the user has answered that question, whatever the answer. */
  answerDecoderQuestion(): void;
}

/** The App settings that `saving` has stored, as soon as it has read them. */
export function createAppSettings({
  saving,
  clock,
  idGenerator,
}: {
  saving: Saving;
  clock: Clock;
  idGenerator: IdGenerator;
}): AppSettingsController {
  let settings = NOTHING_CHOSEN;
  /** The id of the record, which it keeps; null before the first write ever. */
  let id: string | null = null;
  const sound = createValue(DEFAULT_SOUND);
  const uiChoice = createValue(NOTHING_CHOSEN.ui);
  const decoderQuestionOpen = createValue(false);

  /** Makes `next` the settings that hold now. */
  const use = (next: AppSettings) => {
    settings = next;
    const { volume, muted } = next;
    const heard = { volume: volume ?? DEFAULT_SOUND.volume, muted };
    // A copy with the same content would be told as a change.
    if (!isSameSound(heard, sound.get())) sound.set(heard);
    uiChoice.set(next.ui);
  };
  /** Writes all of the settings as they are now. */
  const save = () => {
    id ??= idGenerator.newId();
    const record = liveRecord(clock, {
      id,
      key: APP_SETTINGS_KEY,
      content: settings,
    });
    void saving.write(({ appSettings }) => appSettings.put(record));
  };

  /** Whether it is known by now what is stored. */
  let arrived = false;
  /**
   * What the user changed before that. A change only sets the values that the
   * user chose, so that made again on the stored settings it leaves the others
   * as they are.
   */
  const early: Change[] = [];
  /** Makes a change of the user, and writes it as soon as that is possible. */
  const make = (change: Change) => {
    use(change(settings));
    if (arrived) save();
    else early.push(change);
  };

  const arrival = saving.opened.then((storage) => {
    arrived = true;
    const stored = storage?.appSettings;
    if (stored) {
      id = stored.id;
      use(early.reduce((next, change) => change(next), stored.content));
    }
    if (early.length > 0) save();
    decoderQuestionOpen.set(storage !== null && !settings.decoderOfferAnswered);
    return settings.ui;
  });

  return {
    sound,
    changeSound(change) {
      const before = sound.get();
      const chosen = change(before);
      if (isSameSound({ ...before, ...chosen }, before)) return;
      make((current) => ({ ...current, ...chosen }));
    },
    uiChoice,
    decoderQuestionOpen,
    answerDecoderQuestion() {
      if (settings.decoderOfferAnswered) return;
      decoderQuestionOpen.set(false);
      make((current) => ({ ...current, decoderOfferAnswered: true }));
    },
    uiChoiceAtStart: within(clock, LONGEST_WAIT_FOR_UI_MS, arrival).then(
      (read) => read ?? "auto",
    ),
    changeUi(ui) {
      // Until the stored choice is known, the same one may differ from that.
      if (arrived && ui === settings.ui) return;
      make((current) => ({ ...current, ui }));
    },
    fontSizes: {
      initial: (track) =>
        settings.fontSizePercent[track] ?? DEFAULT_FONT_SIZE_PERCENT,
      chosen(track, percent) {
        make((current) => ({
          ...current,
          fontSizePercent: { ...current.fontSizePercent, [track]: percent },
        }));
      },
    },
    audioPreference: {
      current: () => settings.audioPreference,
      chosen({ language, name }) {
        if (language === null && name === null) return;
        make((current) => ({
          ...current,
          audioPreference: { language, name },
        }));
      },
    },
  };
}
