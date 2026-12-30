// On a page in a frame, whose reloads are real ones: a reload of the page of the tests
// would take the test with it. How Chrome loses a reload is shown end to end, in
// update-recovery.spec.ts.
import { expect, it, onTestFinished, vi } from "vitest";
import { createPageReload } from "./page-reload.ts";

/** A page of its own in a frame, and what waits for it to load again. */
async function pageInFrame() {
  const frame = document.createElement("iframe");
  onTestFinished(() => frame.remove());
  /** Resolves at the next load of the frame. */
  const nextLoad = () =>
    new Promise((resolve) =>
      frame.addEventListener("load", resolve, { once: true }),
    );
  // No URL of the server: for that of a test Vite gives a frame the page of the app.
  const url = URL.createObjectURL(new Blob([""], { type: "text/html" }));
  onTestFinished(() => URL.revokeObjectURL(url));
  frame.src = url;
  const loaded = nextLoad();
  document.body.append(frame);
  await loaded;
  return { page: frame.contentWindow!, nextLoad };
}

it("reloads the page and gives up nothing that it still loads", async () => {
  const { page, nextLoad } = await pageInFrame();
  const stop = vi.spyOn(page, "stop");
  const reloaded = nextLoad();

  createPageReload(page)();

  expect(stop).not.toHaveBeenCalled();
  await reloaded;
});

it("gives up the reload before, which may be lost, for each further one (BUILD-13)", async () => {
  const { page, nextLoad } = await pageInFrame();
  const stop = vi.spyOn(page, "stop");
  const reloadPage = createPageReload(page);
  const reloaded = nextLoad();

  reloadPage();
  reloadPage();
  expect(stop).toHaveBeenCalledTimes(1);
  reloadPage();
  expect(stop).toHaveBeenCalledTimes(2);

  // The last call has to reload, as it has given up the one before.
  await reloaded;
});
