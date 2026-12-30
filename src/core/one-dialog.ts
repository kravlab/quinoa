// The rule that only one file dialog is open at a time.

/**
 * Shows the file dialog of `show` and hands what the user ends it with to
 * `use`; does neither while a dialog is open already, since a browser shows one
 * at a time. `use` gets the choice as soon as the dialog ends: an opening that
 * a newer pick is to cancel must not get any further first.
 */
export type InOneDialog = <T>(
  show: () => Promise<T>,
  use: (chosen: T) => void | Promise<void>,
) => Promise<void>;

/** Shows the dialogs of an app, none of which is open yet. */
export function createOneDialog(): InOneDialog {
  let dialogOpen = false;
  return async (show, use) => {
    if (dialogOpen) return;
    dialogOpen = true;
    let chosen: Awaited<ReturnType<typeof show>>;
    try {
      chosen = await show();
    } finally {
      dialogOpen = false;
    }
    await use(chosen);
  };
}
