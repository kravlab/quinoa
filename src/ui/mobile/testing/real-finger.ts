// A finger of the browser itself, for what the browser decides about a touch
// before the page hears of it. The fingers of touch.ts only send events.
import { cdp } from "vitest/browser";

/** A point as a tap in the page around the one of the test, which holds it. */
function inTopPage({ x, y }: { readonly x: number; readonly y: number }) {
  const frame = window.frameElement!.getBoundingClientRect();
  // Vitest shows a page that is too large for its window smaller.
  const scale = frame.width / innerWidth;
  return { x: frame.x + x * scale, y: frame.y + y * scale };
}

/** Taps this point of the window. The browser may take a nearby element for it. */
export async function tapAt(point: {
  readonly x: number;
  readonly y: number;
}): Promise<void> {
  // The provider's types, which declare `send`, would bring the globals of Node
  // into the page code.
  const session = cdp() as unknown as {
    send(method: string, params: object): Promise<unknown>;
  };
  /** Has the browser act as one with a touch screen, or not. */
  const emulate = (enabled: boolean) =>
    session.send("Emulation.setTouchEmulationEnabled", { enabled });
  await emulate(true);
  try {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [inTopPage(point)],
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await emulate(false);
  }
}
