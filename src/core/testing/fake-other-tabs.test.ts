import { describe, expect, it } from "vitest";
import type { TabMessage } from "../other-tabs.ts";
import {
  describeOtherTabsContract,
  type OpenTab,
} from "../other-tabs.contract.ts";
import { settled } from "./app-harness.ts";
import { FakeOtherTabs, FakeTabs } from "./fake-other-tabs.ts";

describeOtherTabsContract("FakeOtherTabs", () => {
  const tabs = new FakeTabs();
  const opened: OpenTab[] = [];
  return {
    async openTab() {
      const otherTabs = new FakeOtherTabs(tabs);
      const tab = { otherTabs, close: () => otherTabs.close() };
      opened.push(tab);
      return tab;
    },
    dispose() {
      for (const { close } of opened) close();
    },
  };
});

const CHANGED: TabMessage = { type: "dictionaries-changed" };
const WANTED: TabMessage = { type: "imports-wanted" };

/** Two tabs of one browser, and what the second one has heard. */
function twoTabs() {
  const tabs = new FakeTabs();
  const first = new FakeOtherTabs(tabs);
  const second = new FakeOtherTabs(tabs);
  const heard: string[] = [];
  second.listen({
    message: ({ type }) => heard.push(type),
    closed: () => heard.push("closed"),
  });
  return { first, second, heard };
}

describe("FakeOtherTabs", () => {
  it("holds back all that is sent to one tab, as if it were frozen (STORE-23)", async () => {
    const { first, second, heard } = twoTabs();
    first.send(CHANGED);
    const letGo = second.holdArrivals();
    first.send(WANTED);
    first.close();
    await settled();
    expect(heard).toEqual([]);

    letGo();

    await settled();
    expect(heard).toEqual([CHANGED.type, WANTED.type, "closed"]);
  });

  it("sends and hears nothing once it is closed", async () => {
    const { first, second, heard } = twoTabs();
    first.send(CHANGED);
    second.close();
    first.send(CHANGED);
    await settled();
    expect(heard).toEqual([]);

    const other = twoTabs();
    other.first.close();
    other.first.send(CHANGED);
    await settled();
    expect(other.heard).toEqual([]);
  });

  it("is a tab without others unless it is given some", async () => {
    const heard: TabMessage[] = [];
    new FakeOtherTabs().listen({
      message: (message) => heard.push(message),
      closed() {},
    });

    new FakeOtherTabs().send(CHANGED);

    await settled();
    expect(heard).toEqual([]);
  });
});
