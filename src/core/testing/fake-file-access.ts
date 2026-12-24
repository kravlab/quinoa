import type { FileAccess, PickedFile } from "../file-access.ts";

/** How the user ends a dialog: by choosing files, or by closing it. */
export type Choice = readonly PickedFile[] | "cancelled";

/** What `pick` gives for a choice. */
const filesOf = (choice: Choice) => (choice === "cancelled" ? [] : choice);

/** Stands in for the file dialog in unit tests: the test says what is picked. */
export class FakeFileAccess implements FileAccess {
  /** Functions, so that nothing is rejected before the dialog is shown. */
  readonly #dialogs: (() => Promise<readonly PickedFile[]>)[] = [];
  #dialogsShown = 0;
  #oneFileDialogsShown = 0;

  /** How many times the user has been asked for files. */
  get dialogsShown(): number {
    return this.#dialogsShown;
  }

  /** How many of those times one file was asked for, with `pickOne`. */
  get oneFileDialogsShown(): number {
    return this.#oneFileDialogsShown;
  }

  /** Queues what the user does in the next dialog that has no choice yet. */
  nextPick(choice: Choice): void {
    this.#dialogs.push(() => Promise.resolve(filesOf(choice)));
  }

  /** Queues a dialog that stays open until the returned function is called. */
  nextPickPending(): (choice: Choice) => void {
    let choose!: (choice: Choice) => void;
    const files = new Promise<readonly PickedFile[]>((resolve) => {
      choose = (choice) => resolve(filesOf(choice));
    });
    this.#dialogs.push(() => files);
    return choose;
  }

  /** Queues a dialog that cannot be shown. */
  nextPickFails(cause: unknown): void {
    this.#dialogs.push(() => Promise.reject(cause));
  }

  /** Ends the dialog the way that was queued first. */
  pick(): Promise<readonly PickedFile[]> {
    this.#dialogsShown += 1;
    const dialog = this.#dialogs.shift();
    // A test that forgot to queue must not pass as if the user had cancelled.
    if (!dialog) return Promise.reject(new Error("No pick was queued."));
    return dialog();
  }

  /** Ends a dialog for one file the way that was queued first. */
  async pickOne(): Promise<PickedFile | null> {
    this.#oneFileDialogsShown += 1;
    const files = await this.pick();
    return files[0] ?? null;
  }
}
