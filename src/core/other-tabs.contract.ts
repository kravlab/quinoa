// What every OtherTabs must do (QA-2). The same suite checks the platform
// implementation in Chrome and the fake the unit tests use, so that the fake
// cannot drift from the real thing.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { OtherTabs, TabMessage } from "./other-tabs.ts";

/** One open tab. */
export interface OpenTab {
  /** The other tabs as this one sees them. */
  readonly otherTabs: OtherTabs;
  /** Closes the tab, as a user does. */
  close(): void;
}

/** A browser without a tab of the app. */
export interface OtherTabsHarness {
  /** Opens one more tab. */
  openTab(): Promise<OpenTab>;
  /** Closes every tab that is still open; runs after every test. */
  dispose(): void;
}

/** What a tab has heard: a message with who sent it, or who has closed. */
type Heard =
  | { readonly message: TabMessage; readonly from: string }
  | { readonly closed: string };

const CHANGED: TabMessage = { type: "dictionaries-changed" };
const WANTED: TabMessage = { type: "imports-wanted" };

/** A message that differs from every other with another id. */
const cancel = (dictionary: string): TabMessage => ({
  type: "cancel-import",
  dictionary,
});

/** The messages among what a tab has heard. */
const messagesIn = (heard: readonly Heard[]) =>
  heard.flatMap((one) => ("message" in one ? [one.message] : []));

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeOtherTabsContract(
  name: string,
  setup: () => OtherTabsHarness,
): void {
  /** Gives what opens tabs that listen; they are closed when the test ends. */
  const start = () => {
    const harness = setup();
    onTestFinished(() => harness.dispose());
    return async () => {
      const { otherTabs, close } = await harness.openTab();
      const heard: Heard[] = [];
      otherTabs.listen({
        message: (message, from) => heard.push({ message, from }),
        closed: (from) => heard.push({ closed: from }),
      });
      return {
        heard,
        send: (message: TabMessage) => otherTabs.send(message),
        close,
      };
    };
  };

  /** Waits until a tab has heard exactly these messages, and gives the senders. */
  const got = async (
    { heard }: { readonly heard: readonly Heard[] },
    ...messages: readonly TabMessage[]
  ) => {
    await vi.waitFor(() => expect(messagesIn(heard)).toEqual(messages));
    return heard.flatMap((one) => ("from" in one ? [one.from] : []));
  };

  describe(`${name} as OtherTabs`, () => {
    it("sends a message to every other tab and not to its own (ARCH-25)", async () => {
      const openTab = start();
      const [first, second, third] = [
        await openTab(),
        await openTab(),
        await openTab(),
      ];

      first.send(CHANGED);

      await got(second, CHANGED);
      await got(third, CHANGED);
      // Its own message would have come before the answer.
      second.send(WANTED);
      await got(first, WANTED);
    });

    it("tells which messages come from the same tab", async () => {
      const openTab = start();
      const [listening, one, other] = [
        await openTab(),
        await openTab(),
        await openTab(),
      ];
      one.send(CHANGED);
      const [from] = await got(listening, CHANGED);
      other.send(CHANGED);
      await got(listening, CHANGED, CHANGED);

      one.send(WANTED);

      const senders = await got(listening, CHANGED, CHANGED, WANTED);
      expect(senders).toEqual([from, senders[1], from]);
      expect(senders[1]).not.toBe(from);
    });

    it("gives each tab a copy of what was sent", async () => {
      const openTab = start();
      const [sender, one, other] = [
        await openTab(),
        await openTab(),
        await openTab(),
      ];
      const running = { id: "a", name: "A", progress: 0.5 };
      const sent = { type: "imports" as const, imports: [{ ...running }] };

      sender.send(sent);
      sent.imports[0]!.progress = 1;

      const expected: TabMessage = { type: "imports", imports: [running] };
      await got(one, expected);
      await got(other, expected);
      const [first, second] = [messagesIn(one.heard), messagesIn(other.heard)];
      expect(first[0]).not.toBe(second[0]);
    });

    it("tells of a tab that has closed, after the messages of that tab", async () => {
      const openTab = start();
      const [listening, closing, staying] = [
        await openTab(),
        await openTab(),
        await openTab(),
      ];
      closing.send(CHANGED);
      const [from] = await got(listening, CHANGED);
      staying.send(CHANGED);
      await got(listening, CHANGED, CHANGED);

      closing.send(cancel("a"));
      closing.send(cancel("b"));
      closing.close();

      await vi.waitFor(() =>
        expect(listening.heard.slice(2)).toEqual([
          { message: cancel("a"), from },
          { message: cancel("b"), from },
          { closed: from },
        ]),
      );
    });

    it("does not tell of a tab that closes without a message", async () => {
      const openTab = start();
      const [listening, silent, closing] = [
        await openTab(),
        await openTab(),
        await openTab(),
      ];
      silent.close();
      closing.send(CHANGED);
      const [from] = await got(listening, CHANGED);

      closing.close();

      await vi.waitFor(() =>
        expect(listening.heard).toContainEqual({ closed: from }),
      );
      expect(listening.heard).toEqual([
        { message: CHANGED, from },
        { closed: from },
      ]);
    });

    it("calls no listener before the call of its sender has ended", async () => {
      const openTab = start();
      const [sender, listening] = [await openTab(), await openTab()];

      sender.send(CHANGED);

      expect(listening.heard).toEqual([]);
      await got(listening, CHANGED);
    });

    it("sends nothing to a tab that opens later", async () => {
      const openTab = start();
      const [sender, listening] = [await openTab(), await openTab()];
      sender.send(CHANGED);
      await got(listening, CHANGED);

      const late = await openTab();
      sender.send(WANTED);

      await got(late, WANTED);
    });
  });
}
