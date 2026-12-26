// How much of the video area the panel and the Notices cover (PLAY-11, ERR-8).
import { describe, expect, it } from "vitest";

import { CoveredEdges } from "./covered-edges.svelte.ts";
import { PanelTimer } from "./panel-timer.svelte.ts";

/** What the browser reports for an element of this height. */
const height = (blockSize: number): ResizeObserverSize[] => [
  { blockSize, inlineSize: 300 },
];

describe("the bottom edge", () => {
  it("is covered by the panel while that is shown", () => {
    const panel = new PanelTimer();
    const covered = new CoveredEdges(panel, () => false);
    expect(covered.bottom).toBe(0);

    covered.panelSize = height(80);
    expect(covered.bottom).toBe(80);

    // The size stays the last one that the browser has reported.
    panel.shown = false;
    expect(covered.bottom).toBe(0);
  });
});

describe("the top edge", () => {
  it("is covered by the stack while that has a Notice", () => {
    let hasNotice = true;
    const covered = new CoveredEdges(new PanelTimer(), () => hasNotice);
    expect(covered.top).toBe(0);

    covered.noticesSize = height(90);
    expect(covered.top).toBe(90);

    // The padding of the empty stack covers nothing.
    hasNotice = false;
    covered.noticesSize = height(32);
    expect(covered.top).toBe(0);
  });
});
