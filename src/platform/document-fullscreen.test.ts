// The Fullscreen of platform in Chrome, entered by real clicks.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { describeFullscreenContract } from "../core/fullscreen.contract.ts";
import { read } from "../core/observable.ts";
import { createDocumentFullscreen } from "./document-fullscreen.ts";

/** The Keyboard Lock API of Chrome, which TypeScript does not know. */
const { keyboard } = navigator as unknown as {
  keyboard: Record<"lock" | "unlock", (keys?: string[]) => unknown>;
};

/** A button to click for a user gesture, and how to remove it again. */
function gestureButton() {
  const button = document.createElement("button");
  button.textContent = "gesture";
  document.body.append(button);
  return {
    /** Runs `action` in the handler of a real click and settles as it does. */
    async run(action: () => Promise<void>): Promise<void> {
      const outcome = new Promise<void>((resolve, reject) => {
        button.onclick = () => void action().then(resolve, reject);
      });
      // Handled already: it may reject before the click is reported back.
      outcome.catch(() => {});
      await userEvent.click(button);
      return outcome;
    },
    /** Leaves fullscreen, if the test is still in it, and removes the button. */
    async dispose(): Promise<void> {
      if (document.fullscreenElement) await document.exitFullscreen();
      button.remove();
    },
  };
}

/** A browser counts a gesture for a few seconds, which this waits out. */
async function gestureExpired(): Promise<void> {
  await vi.waitUntil(() => !navigator.userActivation.isActive, {
    timeout: 10_000,
  });
}

// First in the file, so that there is usually no click left to wait out.
describe("createDocumentFullscreen", () => {
  it("rejects with the reason of a browser that refuses", async () => {
    const fullscreen = createDocumentFullscreen();
    await gestureExpired();

    const entering = fullscreen.enter();

    await expect(entering).rejects.toBeInstanceOf(TypeError);
    expect(read(fullscreen.active)).toBe(false);
  }, 15_000);

  // The browser would refuse a second request that has no gesture.
  it("does not ask the browser again while active", async () => {
    const fullscreen = createDocumentFullscreen();
    const button = gestureButton();
    onTestFinished(() => button.dispose());
    await button.run(() => fullscreen.enter());
    await gestureExpired();

    await expect(fullscreen.enter()).resolves.toBeUndefined();
  }, 15_000);

  // Watched and not replaced: no test can press a key that the browser itself
  // acts on, so this shows only what the browser is asked for.
  it("asks for the Esc key as long as it is active (PLAY-25)", async () => {
    const lock = vi.spyOn(keyboard, "lock");
    const unlock = vi.spyOn(keyboard, "unlock");
    onTestFinished(() => void vi.restoreAllMocks());
    const fullscreen = createDocumentFullscreen();
    const button = gestureButton();
    onTestFinished(() => button.dispose());
    expect(lock).not.toHaveBeenCalled();

    await button.run(() => fullscreen.enter());
    expect(lock).toHaveBeenCalledWith(["Escape"]);

    unlock.mockClear();
    // As the user does it, without the app.
    await document.exitFullscreen();
    await expect.poll(() => unlock.mock.calls.length).toBeGreaterThan(0);
  });
});

describeFullscreenContract("createDocumentFullscreen", () => {
  const button = gestureButton();
  return Promise.resolve({
    fullscreen: createDocumentFullscreen(),
    withUserGesture: (action) => button.run(action),
    leaveAsUser: () => document.exitFullscreen(),
    dispose: () => button.dispose(),
  });
});
