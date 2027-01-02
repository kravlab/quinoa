import { describe, expect, it } from "vitest";
import {
  createCommands,
  type CommandHandlers,
  type CommandObserver,
  type CommandRun,
  type PlainCommandId,
} from "./commands.ts";
import { createValue, read } from "./observable.ts";

/** Handlers that do nothing, so that a test names only the one it is about. */
function handlers(own: Partial<CommandHandlers> = {}): CommandHandlers {
  return {
    "play.toggle": () => {},
    "play.stop": () => {},
    "play.seek-to": () => {},
    "play.seek-step": () => {},
    "play.set-speed": () => {},
    "play.speed-step": () => {},
    "play.set-audio-track": () => {},
    "play.next-audio-track": () => {},
    "play.set-volume": () => {},
    "play.volume-step": () => {},
    "play.toggle-mute": () => {},
    "play.toggle-fullscreen": () => {},
    "play.retry": () => {},
    "app.escape": () => {},
    "app.close-panel": () => {},
    "app.open-file": () => {},
    "app.open-menu": () => {},
    "app.open-settings": () => {},
    "app.open-about": () => {},
    "app.set-ui": () => {},
    "app.install": () => {},
    "app.reload": () => {},
    "app.download-decoder": () => {},
    "app.download-decoder-and-open": () => {},
    "app.remove-decoder": () => {},
    "app.decline-decoder": () => {},
    "sub.pick-file": () => {},
    "sub.unload": () => {},
    "sub.toggle-visible": () => {},
    "sub.set-font-size": () => {},
    "sub.set-encoding": () => {},
    "sub.open-encoding": () => {},
    "pop.open": () => {},
    "pop.close": () => {},
    "pop.retry-lookup": () => {},
    "dict.open-settings": () => {},
    "dict.import": () => {},
    "dict.cancel-import": () => {},
    "dict.pick-again": () => {},
    "dict.dismiss-failed": () => {},
    "dict.remove": () => {},
    "dict.set-enabled": () => {},
    "dict.move": () => {},
    "sub.set-frame-rate": () => {},
    "sub.offset-step": () => {},
    "sub.set-offset": () => {},
    "sub.offset-reset": () => {},
    "cue.previous": () => {},
    "cue.next": () => {},
    "cue.start-of-current": () => {},
    ...own,
  };
}

/** Keeps how runs ended, in order: "completed", or the cause of a failure. */
class RecordingObserver implements CommandObserver {
  readonly outcomes: unknown[] = [];

  /** Gives a run that records its end. */
  started(): CommandRun {
    return {
      completed: () => void this.outcomes.push("completed"),
      failed: (cause) => void this.outcomes.push(cause),
    };
  }
}

/** An observer that ignores what it is told. */
const deaf: CommandObserver = {
  started: () => ({ completed() {}, failed() {} }),
};

/** A promise the test settles when it chooses to. */
function deferred() {
  let resolve!: () => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

/** Lets every already settled promise run its reactions. */
const settled = () => new Promise((done) => setTimeout(done));

describe("PlainCommandId", () => {
  // Checked by the type check: a code action passes no arguments, so it must
  // not name a command that needs them.
  it("names only the commands without arguments", () => {
    const plain: PlainCommandId[] = [
      "play.toggle",
      "play.stop",
      "play.toggle-mute",
      "play.toggle-fullscreen",
      "play.retry",
      "app.escape",
      "app.open-file",
      "app.reload",
      "cue.previous",
      "cue.next",
      "cue.start-of-current",
      // @ts-expect-error play.seek-to needs a position.
      "play.seek-to",
      // @ts-expect-error play.seek-step needs a distance.
      "play.seek-step",
      // @ts-expect-error play.set-speed needs a speed.
      "play.set-speed",
      // @ts-expect-error play.speed-step needs a number of steps.
      "play.speed-step",
      // @ts-expect-error play.set-volume needs a volume.
      "play.set-volume",
      // @ts-expect-error play.volume-step needs a change.
      "play.volume-step",
    ];

    expect(plain).toHaveLength(17);
  });
});

describe("createCommands", () => {
  it("runs the handler of the command id in the call", () => {
    const ran: string[] = [];
    const commands = createCommands(
      handlers({
        "play.toggle": () => void ran.push("play.toggle"),
        "app.reload": () => void ran.push("app.reload"),
      }),
      deaf,
    );

    commands.run({ id: "app.reload" });

    expect(ran).toEqual(["app.reload"]);
  });

  it("gives the handler the arguments of the call", () => {
    const seeks: unknown[] = [];
    const commands = createCommands(
      handlers({ "play.seek-to": (args) => void seeks.push(args) }),
      deaf,
    );

    commands.run({ id: "play.seek-to", args: { ms: 1500 } });

    expect(seeks).toEqual([{ ms: 1500 }]);
  });

  // What a run was started before decides what its success means (ERR-21).
  it("tells the observer of a run before its handler does anything", () => {
    const events: string[] = [];
    const commands = createCommands(
      handlers({ "play.toggle": () => void events.push("handler") }),
      {
        started() {
          events.push("started");
          return {
            completed: () => void events.push("completed"),
            failed() {},
          };
        },
      },
    );

    commands.run({ id: "play.toggle" });

    expect(events).toEqual(["started", "handler", "completed"]);
  });

  it("tells the observer that a handler finished", () => {
    const observer = new RecordingObserver();
    const commands = createCommands(handlers(), observer);

    commands.run({ id: "play.toggle" });

    expect(observer.outcomes).toEqual(["completed"]);
  });

  it("counts an asynchronous handler as finished only once it resolves", async () => {
    const observer = new RecordingObserver();
    const work = deferred();
    const commands = createCommands(
      handlers({ "app.open-file": () => work.promise }),
      observer,
    );

    commands.run({ id: "app.open-file" });
    await settled();
    expect(observer.outcomes).toEqual([]);

    work.resolve();
    await settled();
    expect(observer.outcomes).toEqual(["completed"]);
  });

  it("gives the observer what a handler throws instead of throwing it", () => {
    const observer = new RecordingObserver();
    const cause = new Error("thrown");
    const commands = createCommands(
      handlers({
        "play.toggle": () => {
          throw cause;
        },
      }),
      observer,
    );

    commands.run({ id: "play.toggle" });

    expect(observer.outcomes).toEqual([cause]);
  });

  it("gives the observer what an asynchronous handler rejects with", async () => {
    const observer = new RecordingObserver();
    const cause = new Error("rejected");
    const commands = createCommands(
      handlers({ "app.open-file": () => Promise.reject(cause) }),
      observer,
    );

    commands.run({ id: "app.open-file" });
    await settled();

    expect(observer.outcomes).toEqual([cause]);
  });

  it("counts a command as available when nothing says otherwise", () => {
    const commands = createCommands(handlers(), deaf);

    expect(read(commands.available("play.toggle"))).toBe(true);
  });

  it("has a command available as its own observable says", () => {
    const installable = createValue(false);
    const commands = createCommands(handlers(), deaf, {
      "app.install": installable,
    });
    const seen: boolean[] = [];
    commands.available("app.install").subscribe((value) => seen.push(value));

    installable.set(true);
    installable.set(false);

    expect(seen).toEqual([false, true, false]);
    expect(read(commands.available("play.toggle"))).toBe(true);
  });
});
