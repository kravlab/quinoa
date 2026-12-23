// Wires core together behind the seams it is given; the composition root calls it.
import { createCommands, type Commands } from "./commands.ts";
import type { FileAccess, PickedFile } from "./file-access.ts";
import type { Logger } from "./logger.ts";
import { createNotices, type Notice } from "./notices.ts";
import type { Observable } from "./observable.ts";
import type { PlayerEngine } from "./player-engine.ts";
import { createPlayer, type Player } from "./player.ts";
import { createReporter } from "./reporter.ts";

/** What core needs from outside. */
export interface AppDependencies {
  readonly fileAccess: FileAccess;
  /** Picks the engine for a file (ARCH-11). Every call gives a new engine. */
  createEngine(file: PickedFile): PlayerEngine;
  readonly logger: Logger;
  /** Loads the app anew, which drops all of its state. */
  reloadPage(): void;
}

/** Everything the UI reads and does goes through this (ARCH-7). */
export interface App {
  readonly commands: Commands;
  readonly player: Player;
  readonly notices: {
    readonly visible: Observable<readonly Notice[]>;
    /** Removes the Notice the user closed; an unknown id changes nothing. */
    close(id: number): void;
  };
  /** For the global handlers of failures that no command caused (ERR-14). */
  reportUnexpectedError(cause: unknown): void;
}

/** An app with no video open. */
export function createApp(dependencies: AppDependencies): App {
  const { fileAccess, logger } = dependencies;
  const notices = createNotices();
  const reporter = createReporter({ logger, notices });
  const { player, open, toggle, seekTo } = createPlayer({
    createEngine: (file) => dependencies.createEngine(file),
    reporter,
    notices,
  });

  /** How many unexpected errors have been reported. */
  let unexpectedErrors = 0;
  /** Reports a failure without a typed code (ERR-14). */
  const reportUnexpectedError = (cause: unknown) => {
    unexpectedErrors += 1;
    reporter.report({ code: "app.unexpected-error", params: {} }, cause);
  };

  let dialogOpen = false;
  /** Lets the user pick files and opens the video among them. */
  const openFile = async () => {
    // A browser shows one dialog at a time.
    if (dialogOpen) return;
    dialogOpen = true;
    let files: readonly PickedFile[];
    try {
      files = await fileAccess.pick();
    } finally {
      dialogOpen = false;
    }
    await open(files);
  };

  const commands = createCommands(
    {
      "play.toggle": toggle,
      "play.seek-to": ({ ms }) => seekTo(ms),
      "app.open-file": openFile,
      "app.reload": () => dependencies.reloadPage(),
    },
    {
      started: () => {
        const errorsBefore = unexpectedErrors;
        return {
          completed() {
            // Only a command run after the latest unexpected error ends its
            // series (ERR-21), not one that was already running then.
            if (unexpectedErrors === errorsBefore) {
              reporter.succeeded("app.unexpected-error");
            }
          },
          failed: reportUnexpectedError,
        };
      },
    },
  );

  return {
    commands,
    player,
    notices,
    reportUnexpectedError,
  };
}
