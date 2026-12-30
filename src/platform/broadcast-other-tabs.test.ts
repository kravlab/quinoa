// The OtherTabs of platform between real pages in Chrome: each tab is a frame, which
// ends as a page does when it is removed.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import {
  describeOtherTabsContract,
  type OpenTab,
  type OtherTabsHarness,
} from "../core/other-tabs.contract.ts";
import type { createOtherTabs } from "./broadcast-other-tabs.ts";

/** The page of a tab: it runs the module itself and gives its export to the test. */
const PAGE = `<script type="module">
  import { createOtherTabs } from "${new URL("./broadcast-other-tabs.ts", import.meta.url).href}";
  window.createOtherTabs = createOtherTabs;
</script>`;

/** The window of such a page. */
type TabWindow = Window &
  typeof globalThis & { createOtherTabs: typeof createOtherTabs };

/** Opens a page and waits until its script has run. */
async function openPage(): Promise<HTMLIFrameElement> {
  const frame = document.createElement("iframe");
  frame.srcdoc = PAGE;
  document.body.append(frame);
  // Its own page is there only once it has loaded, after its scripts.
  await new Promise((resolve) =>
    frame.addEventListener("load", resolve, { once: true }),
  );
  return frame;
}

/** The tabs of one test, apart from those of all others. */
function browser(): OtherTabsHarness {
  const name = crypto.randomUUID();
  const opened: OpenTab[] = [];
  return {
    async openTab() {
      const frame = await openPage();
      const { createOtherTabs } = frame.contentWindow as TabWindow;
      const tab = {
        otherTabs: createOtherTabs({ name }),
        close: () => frame.remove(),
      };
      opened.push(tab);
      return tab;
    },
    dispose() {
      for (const { close } of opened) close();
    },
  };
}

describeOtherTabsContract("createOtherTabs", browser);

/** Opens a page that is closed when the test ends, and gives what it exports. */
const open = async () => {
  const frame = await openPage();
  onTestFinished(() => frame.remove());
  const { createOtherTabs } = frame.contentWindow as TabWindow;
  return { frame, createOtherTabs };
};

describe("createOtherTabs in a page that still waits for its lock", () => {
  it("sends nothing before it has the lock, and then all in order", async () => {
    const name = crypto.randomUUID();
    const heard: string[] = [];
    (await open()).createOtherTabs({ name }).listen({
      message: (message) =>
        heard.push(
          message.type === "cancel-import" ? message.dictionary : message.type,
        ),
      closed: () => heard.push("closed"),
    });
    const { frame, createOtherTabs } = await open();
    const { locks } = (frame.contentWindow as TabWindow).navigator;
    let grant!: () => void;
    const granted = new Promise<void>((resolve) => (grant = resolve));
    const request = locks.request.bind(locks) as (
      ...args: unknown[]
    ) => Promise<unknown>;
    vi.spyOn(locks, "request").mockImplementation(async (...args) => {
      await granted;
      return request(...args);
    });
    const waiting = createOtherTabs({ name });
    const changing = { type: "cancel-import" as const, dictionary: "a" };
    waiting.send(changing);
    changing.dictionary = "changed after it was sent";
    waiting.send({ type: "cancel-import", dictionary: "b" });
    // Comes after what the other one would have sent too early.
    const third = (await open()).createOtherTabs({ name });
    third.send({ type: "imports-wanted" });
    await vi.waitFor(() => expect(heard).toEqual(["imports-wanted"]));

    grant();

    await vi.waitFor(() => expect(heard).toEqual(["imports-wanted", "a", "b"]));
  });
});

describe("createOtherTabs in a page that hears of the end of another", () => {
  it("tells its last message first, even when the lock is freed before that", async () => {
    const name = crypto.randomUUID();
    const { frame, createOtherTabs } = await open();
    const { locks } = (frame.contentWindow as TabWindow).navigator;
    let free!: () => void;
    const freed = new Promise<void>((resolve) => (free = resolve));
    vi.spyOn(locks, "request").mockImplementation(() => freed);
    const heard: string[] = [];
    createOtherTabs({ name }).listen({
      message: ({ type }) => heard.push(type),
      closed: () => heard.push("closed"),
    });
    const closing = (await open()).createOtherTabs({ name });
    closing.send({ type: "dictionaries-changed" });
    await vi.waitFor(() => expect(heard).toEqual(["dictionaries-changed"]));

    closing.send({ type: "imports-wanted" });
    free();

    await vi.waitFor(() =>
      expect(heard).toEqual([
        "dictionaries-changed",
        "imports-wanted",
        "closed",
      ]),
    );
  });
});

describe("createOtherTabs in a page whose browser refuses its locks", () => {
  /**
   * A page that is refused every lock from now on, and its uncaught errors. Those of
   * the page of the tests would fail the run.
   */
  const refuseLocks = ({ contentWindow }: HTMLIFrameElement) => {
    const page = contentWindow as TabWindow;
    const cause = new DOMException("refused", "SecurityError");
    vi.spyOn(page.navigator.locks, "request").mockImplementation(() =>
      page.Promise.reject(cause),
    );
    const uncaught: unknown[] = [];
    page.addEventListener("unhandledrejection", (event) => {
      event.preventDefault();
      uncaught.push(event.reason);
    });
    return { cause, uncaught };
  };

  it("leaves the refusal of its own uncaught, once for all messages", async () => {
    const { frame, createOtherTabs } = await open();
    const { cause, uncaught } = refuseLocks(frame);

    const otherTabs = createOtherTabs({ name: crypto.randomUUID() });
    otherTabs.send({ type: "dictionaries-changed" });
    otherTabs.send({ type: "imports-wanted" });

    await vi.waitFor(() => expect(uncaught).toEqual([cause]));
    // Whatever else is unhandled has been told by then.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(uncaught).toEqual([cause]);
  });

  it("leaves the refusal of that of another tab uncaught and hears its messages", async () => {
    const name = crypto.randomUUID();
    const sender = (await open()).createOtherTabs({ name });
    const { frame, createOtherTabs } = await open();
    const heard: string[] = [];
    createOtherTabs({ name }).listen({
      message: ({ type }) => heard.push(type),
      closed: () => heard.push("closed"),
    });
    const { cause, uncaught } = refuseLocks(frame);

    sender.send({ type: "dictionaries-changed" });

    await vi.waitFor(() => expect(uncaught).toEqual([cause]));
    expect(heard).toEqual(["dictionaries-changed"]);
  });
});
