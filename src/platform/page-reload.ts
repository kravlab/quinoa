// The reload of the page, which may have to be asked for more than once (BUILD-13).

/** What of the window it takes to reload its page. */
interface ReloadablePage {
  stop(): void;
  readonly location: Pick<Location, "reload">;
}

/**
 * Gives the function that reloads `page`. When the page still lives at a further call,
 * that call gives up the reload before, whose answer Chrome can lose when the service
 * worker is replaced meanwhile. Without that, Chrome ignores a further reload as long as
 * the one before is under way, unless the user has just done something in the page.
 */
export function createPageReload(page: ReloadablePage = window): () => void {
  let asked = false;
  return () => {
    if (asked) page.stop();
    asked = true;
    page.location.reload();
  };
}
