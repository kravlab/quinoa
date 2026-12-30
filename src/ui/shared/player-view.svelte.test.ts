// What both UIs derive from the app, and what they do about it (PLAY-10, ERR-12,
// UI-9). The infix of the file name lets the tests make effects, as a component
// does.
import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { App } from "../../core/app.ts";
import { AppHarness } from "../../core/testing/app-harness.ts";
import { clickWord, withWords } from "../../core/testing/clicked-word.ts";
import { SHARED_BUTTONS } from "./control-commands.ts";
import { PanelTimer } from "./panel-timer.svelte.ts";
import { PlayerView } from "./player-view.svelte.ts";

/** Ends the effects of the views that the running test has made. */
let unmount = () => {};
afterEach(() => {
  unmount();
  vi.useRealTimers();
});

/** The view of a UI that shows `app`; `panel` and `showPanel` are its own. */
function mountView(
  app: () => App,
  panel = new PanelTimer(),
  showPanel = () => panel.show(),
): PlayerView {
  let view!: PlayerView;
  unmount = $effect.root(() => {
    view = new PlayerView(app, panel, showPanel);
    // Follows the panel, as the markup of a UI does.
    $effect(() => void view.contentPanel);
  });
  flushSync();
  return view;
}

describe("the panel with a frame of its own", () => {
  it("is the open one, but never the app menu", () => {
    const { app } = new AppHarness();
    const view = mountView(() => app);
    expect(view.contentPanel).toBeNull();

    app.commands.run(SHARED_BUTTONS.settings);
    expect(view.contentPanel).toBe("settings");

    app.commands.run(SHARED_BUTTONS.appMenu);
    expect(view.contentPanel).toBeNull();
  });
});

describe("the control panel", () => {
  /** Lets `ms` go by once the effects have run. */
  function pass(ms: number) {
    flushSync();
    vi.advanceTimersByTime(ms);
  }

  it("goes away only while the video plays", async () => {
    const harness = await withWords();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const panel = new PanelTimer();
    mountView(() => harness.app, panel);
    pass(3_000);
    expect(panel.shown).toBe(true);

    void harness.engine.play();
    pass(3_000);
    expect(panel.shown).toBe(false);

    harness.engine.pause();
    pass(3_000);
    expect(panel.shown).toBe(true);
  });

  // The browser may still claim to play after the pop-up has paused the video.
  it("stays while a Translation pop-up is open", async () => {
    const harness = await withWords();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const panel = new PanelTimer();
    mountView(() => harness.app, panel);
    vi.spyOn(harness.engine, "pause").mockImplementation(() => {});
    void harness.engine.play();
    clickWord(harness, "panic");
    pass(3_000);
    expect(panel.shown).toBe(true);

    harness.app.commands.run({ id: "pop.close" });
    pass(3_000);
    expect(panel.shown).toBe(false);
  });
});

describe("a request for the Encoding item of a track", () => {
  it("brings the panel in sight as the UI does, and opens the list", async () => {
    const harness = await withWords();
    const showPanel = vi.fn();
    const { subtitlesMenu } = mountView(
      () => harness.app,
      new PanelTimer(),
      showPanel,
    );
    expect(showPanel).not.toHaveBeenCalled();

    harness.app.commands.run({ id: "sub.open-encoding", args: { track: 1 } });

    expect(showPanel).toHaveBeenCalledOnce();
    expect(subtitlesMenu.isListOpen(1, "encoding")).toBe(true);
  });
});

describe("the stack of Notices", () => {
  it("covers the top of the video only while there is a Notice (ERR-8)", async () => {
    const harness = await withWords();
    const { covered } = mountView(() => harness.app);
    // It has its padding also when it is empty.
    covered.noticesSize = [{ blockSize: 90, inlineSize: 400 }];
    expect(covered.top).toBe(0);

    harness.hasher.failWith(new Error("broken"));
    await harness.open("a.mp4");

    expect(covered.top).toBe(90);
  });
});

describe("the app that is shown", () => {
  /** An app that counts the subscriptions to its open panel, and its count now. */
  function countedApp() {
    const { app } = new AppHarness();
    const counted = { begun: 0, live: 0 };
    const openPanel: App["openPanel"] = {
      subscribe(run) {
        counted.begun += 1;
        counted.live += 1;
        const unsubscribe = app.openPanel.subscribe(run);
        return () => {
          counted.live -= 1;
          unsubscribe();
        };
      },
    };
    return { app: { ...app, openPanel }, counted };
  }

  it("is followed by one subscription, which ends with the view", async () => {
    const { app, counted } = countedApp();
    mountView(() => app);
    const { begun } = counted;

    app.commands.run(SHARED_BUTTONS.settings);
    flushSync();
    app.commands.run(SHARED_BUTTONS.closePanel);
    flushSync();
    await tick();
    expect(counted).toEqual({ begun, live: 1 });

    unmount();
    await tick();
    expect(counted.live).toBe(0);
  });

  it("may be another one later", async () => {
    const first = countedApp();
    const second = countedApp();
    second.app.commands.run(SHARED_BUTTONS.settings);
    let app = $state.raw<App>(first.app);
    const view = mountView(() => app);
    expect(view.contentPanel).toBeNull();

    app = second.app;
    flushSync();
    await tick();

    expect(view.contentPanel).toBe("settings");
    expect(first.counted.live).toBe(0);
  });
});
