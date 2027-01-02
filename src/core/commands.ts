// The command catalog of UI-8: what panel buttons, keys and the actions of codes
// invoke, by id (UI-10, Appendix B).
import { createValue, type Observable } from "./observable.ts";
import type { Speed } from "./speed.ts";
import type { Encoding } from "./subtitles/encodings.ts";
import type { FrameRate, FrameRateSide } from "./subtitles/frame-rate.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";
import type { ClickedWord } from "./subtitles/words.ts";
import type { UiChoice } from "./ui-choice.ts";

/** The arguments of each command; undefined for a command that takes none. */
export interface CommandArgs {
  "play.toggle": undefined;
  "play.stop": undefined;
  "play.seek-to": { readonly ms: number };
  "play.seek-step": { readonly ms: number };
  "play.set-speed": { readonly speed: Speed };
  "play.speed-step": { readonly steps: number };
  /** `number` is the one the Audio track has in the open video. */
  "play.set-audio-track": { readonly number: number };
  "play.next-audio-track": undefined;
  "play.set-volume": { readonly volume: number };
  "play.volume-step": { readonly delta: number };
  "play.toggle-mute": undefined;
  "play.toggle-fullscreen": undefined;
  "play.retry": undefined;
  "app.escape": undefined;
  "app.close-panel": undefined;
  "app.open-file": undefined;
  /** Downloads the decoder of old video formats (ADR 0005). */
  "app.download-decoder": undefined;
  /**
   * Downloads the decoder of old video formats, and then opens the pick that was
   * refused last for needing it.
   */
  "app.download-decoder-and-open": undefined;
  /** Removes that decoder from the device. */
  "app.remove-decoder": undefined;
  /** "Not now" to the question of the first start, which is not asked again. */
  "app.decline-decoder": undefined;
  /** Closes the app menu when it is open already, as its button does (UI-9). */
  "app.open-menu": undefined;
  "app.open-settings": undefined;
  "app.open-about": undefined;
  /** Applies at the next start (UI-3). */
  "app.set-ui": { readonly ui: UiChoice };
  /** Does nothing while the browser does not offer to install the app (BUILD-19). */
  "app.install": undefined;
  "app.reload": undefined;
  "sub.pick-file": { readonly track: TrackNumber };
  "sub.unload": { readonly track: TrackNumber };
  "sub.toggle-visible": { readonly track: TrackNumber };
  "sub.set-font-size": {
    readonly track: TrackNumber;
    readonly percent: number;
  };
  "sub.set-encoding": {
    readonly track: TrackNumber;
    readonly encoding: Encoding | "auto";
  };
  "sub.open-encoding": { readonly track: TrackNumber };
  "pop.open": { readonly word: ClickedWord };
  "pop.close": undefined;
  /** `dictionary` is the id of the Tab. */
  "pop.retry-lookup": { readonly dictionary: string };
  "dict.open-settings": undefined;
  "dict.import": undefined;
  /** `dictionary` is the id of a row in the list of dictionaries. */
  "dict.cancel-import": { readonly dictionary: string };
  "dict.pick-again": { readonly dictionary: string };
  "dict.dismiss-failed": { readonly dictionary: string };
  "dict.remove": { readonly dictionary: string };
  "dict.set-enabled": {
    readonly dictionary: string;
    readonly enabled: boolean;
  };
  /** `place` counts from 0 among the imported dictionaries. */
  "dict.move": { readonly dictionary: string; readonly place: number };
  "sub.set-frame-rate": {
    readonly track: TrackNumber;
    readonly side: FrameRateSide;
    readonly fps: FrameRate | null;
  };
  "sub.offset-step": { readonly track: TrackNumber; readonly ms: number };
  /** `ms` is the new Subtitle offset itself, not what is added to it. */
  "sub.set-offset": { readonly track: TrackNumber; readonly ms: number };
  "sub.offset-reset": { readonly track: TrackNumber };
  "cue.previous": undefined;
  "cue.next": undefined;
  "cue.start-of-current": undefined;
}

/** The id of a command, `<area>.<kebab-name>` (UI-10). */
export type CommandId = keyof CommandArgs;

/** The id of a command without arguments. */
export type PlainCommandId = {
  [Id in CommandId]: CommandArgs[Id] extends undefined ? Id : never;
}[CommandId];

/** The id of a command whose only argument is the track it acts on. */
export type TrackCommandId = {
  [Id in CommandId]: CommandArgs[Id] extends undefined
    ? never
    : { readonly track: TrackNumber } extends CommandArgs[Id]
      ? Id
      : never;
}[CommandId];

/** The id of a command whose only argument is the dictionary it acts on. */
export type DictionaryCommandId = {
  [Id in CommandId]: CommandArgs[Id] extends undefined
    ? never
    : { readonly dictionary: string } extends CommandArgs[Id]
      ? Id
      : never;
}[CommandId];

/** A command with its arguments as data, so that a binding table holds it (UI-6). */
export type CommandCall = {
  [Id in CommandId]: CommandArgs[Id] extends undefined
    ? { readonly id: Id }
    : { readonly id: Id; readonly args: CommandArgs[Id] };
}[CommandId];

/** What does the work of each command. */
export type CommandHandlers = {
  readonly [Id in CommandId]: CommandArgs[Id] extends undefined
    ? () => void | Promise<void>
    : (args: CommandArgs[Id]) => void | Promise<void>;
};

/** Learns how one run of a command ended: one of the two is called, once. */
export interface CommandRun {
  /** The command has done its work; for an asynchronous one, it has resolved. */
  completed(): void;
  /** The command threw or rejected with `cause`, which goes no further. */
  failed(cause: unknown): void;
}

/** Learns of each run of a command, before the command does anything. */
export interface CommandObserver {
  /** Called once per run; what it returns is told how that run ends. */
  started(): CommandRun;
}

/** Runs commands by id. */
export interface Commands {
  /**
   * Starts the command and returns without waiting for it. Never throws for a
   * failing command: the observer gets the failure.
   */
  run(call: CommandCall): void;
  /**
   * Whether the command can do anything now; a control that only runs it is shown
   * only while this is true.
   */
  available(id: CommandId): Observable<boolean>;
}

/** The availability of a command that can always do something. */
const ALWAYS: Observable<boolean> = createValue(true);

/** The availability of the commands that are not always available. */
export type CommandAvailability = Readonly<
  Partial<Record<CommandId, Observable<boolean>>>
>;

/**
 * The commands that `handlers` carry out, each run watched by `observer`. A
 * command with no entry in `availability` is always available.
 */
export function createCommands(
  handlers: CommandHandlers,
  observer: CommandObserver,
  availability: CommandAvailability = {},
): Commands {
  return {
    available: (id) => availability[id] ?? ALWAYS,
    run(call) {
      // TypeScript cannot tie the handler picked by id to the args of the same
      // call, so the table is read as one of handlers of anything.
      const byId = handlers as Readonly<
        Record<CommandId, (args: unknown) => void | Promise<void>>
      >;
      const run = observer.started();
      let result: void | Promise<void>;
      try {
        result = byId[call.id]("args" in call ? call.args : undefined);
      } catch (cause) {
        run.failed(cause);
        return;
      }
      // A synchronous handler is reported synchronously, so that the observer
      // learns of it before anything that happens next.
      if (result instanceof Promise) {
        void result.then(
          () => run.completed(),
          (cause: unknown) => run.failed(cause),
        );
      } else {
        run.completed();
      }
    },
  };
}
